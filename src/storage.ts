import path from 'node:path';
import { constants } from 'node:fs';
import { lstat, mkdir, open, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

type Kernel = {
  CreateFileW(name: Buffer, access: number, share: number, security: bigint, disposition: number, flags: number, template: bigint): bigint;
  GetFileInformationByHandle(handle: bigint, info: Buffer): number;
  CloseHandle(handle: bigint): number;
};
function loadKernel(): Kernel {
  if (process.arch !== 'x64') throw Error('secure storage needs Windows x64');
  const ffi = process.getBuiltinModule('node:ffi') as unknown as { dlopen(name: string, api: object): { functions: Kernel } };
  if (!ffi) throw Error('secure storage requires Node 26.13 or later on Windows');
  return ffi.dlopen('kernel32.dll', {
    CreateFileW: { arguments: ['buffer','uint32','uint32','uint64','uint32','uint32','uint64'], return: 'uint64' },
    GetFileInformationByHandle: { arguments: ['uint64','buffer'], return: 'int32' },
    CloseHandle: { arguments: ['uint64'], return: 'int32' }
  }).functions;
}
const kernel = process.platform === 'win32' ? loadKernel() : undefined;

function validName(name: string) {
  if (!name || name === '.' || name === '..' || name.includes('\0') || path.basename(name) !== name ||
    (kernel && (/[<>:"|?*\x00-\x1f]|[. ]$/.test(name) ||
      /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i.test(name)))) throw Error('unsafe artifact name');
}

// Open one component at a time. FILE_LIST_DIRECTORY participates in sharing.
// BACKUP_SEMANTICS | OPEN_REPARSE_POINT, share READ and WRITE for child renames, never DELETE.
function pinWindows(name: string, directory = true) {
  const k = kernel!;
  const h = k.CreateFileW(Buffer.from(name + '\0', 'utf16le'), 0x81, directory ? 3 : 1, 0n, 3, 0x02200000, 0n);
  if (h === 0xffffffffffffffffn) throw Error('artifact pin failed');
  const info = Buffer.alloc(52);
  if (!k.GetFileInformationByHandle(h, info) || (info.readUInt32LE() & 0x410) !== (directory ? 0x10 : 0)) {
    k.CloseHandle(h);
    throw Error('destination escapes through symlink or reparse point');
  }
  return () => { k.CloseHandle(h); };
}

export interface HeldDirectory {
  readonly path: string;
  read(name: string, limit?: number): Promise<Buffer>;
  store(name: string, bytes: Buffer, replace?: boolean): Promise<void>;
  child<T>(name: string, create: boolean, work: (child: HeldDirectory) => Promise<T>): Promise<T>;
}

export async function inDirectory<T>(dir: string, create: boolean, work: (held: string, directory: HeldDirectory) => Promise<T>): Promise<T> {
  const full = path.resolve(dir);
  const root = path.parse(full).root;
  if (kernel ? !/^[a-z]:\\$/i.test(root) : process.platform !== 'linux') throw Error('unsupported storage root');
  return descend(root, full.slice(root.length).split(path.sep).filter(Boolean), create, dir => work(dir.path, dir));
}

// A nested operation must continue from its live handle. Reopening an absolute
// pathname would ignore Linux directory renames and lose the original binding.
async function descend<T>(held: string, parts: string[], create: boolean, work: (dir: HeldDirectory) => Promise<T>): Promise<T> {
  const releases: Array<() => void | Promise<void>> = [];
  let active = true;
  const current = () => {
    if (!active) throw Error('directory pin expired');
    return held;
  };
  try {
    for (const part of parts) {
      validName(part);
      const next = path.join(held, part);
      if (create) {
        try { await mkdir(next, { mode: 0o700 }); }
        catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
      }
      if (kernel) {
        releases.push(pinWindows(next));
        held = next;
      } else {
        const fd = await open(next, constants.O_DIRECTORY | constants.O_NOFOLLOW).catch(e => {
          if (['ENOTDIR','ELOOP'].includes(e.code)) throw Error('destination escapes through symlink');
          throw e;
        });
        releases.push(() => fd.close());
        held = '/proc/self/fd/' + fd.fd;
      }
    }
    return await work({
      get path() { return current(); },
      async read(name, limit) { return readAt(current(), name, limit); },
      async store(name, bytes, replace) { return storeAt(current(), name, bytes, replace); },
      async child(name, create, callback) { return descend(current(), [name], create, callback); }
    });
  } finally {
    active = false;
    for (const release of releases.reverse()) await release();
  }
}

export async function readRegular(file: string, limit?: number) {
  return inDirectory(path.dirname(file), false, (_, dir) => dir.read(path.basename(file), limit));
}

async function readAt(dir: string, name: string, limit = 16 * 1024 * 1024) {
  validName(name);
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 16 * 1024 * 1024) throw Error('invalid file byte limit');
  const target = path.join(dir, name);
  const before = await lstat(target, { bigint: true });
  if (!before.isFile() || before.nlink !== 1n) throw Error('unsafe file or symlink');
  const release = kernel ? pinWindows(target, false) : undefined;
  try {
    const fd = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const actual = await fd.stat({ bigint: true });
      if (!actual.isFile() || !actual.ino || actual.nlink !== 1n || before.dev !== actual.dev || before.ino !== actual.ino)
        throw Error('unexpected file identity');
      if (actual.size > BigInt(limit)) throw Error('regular file exceeds byte limit');
      const data = Buffer.alloc(Number(actual.size));
      let offset = 0;
      while (offset < data.length) {
        const { bytesRead } = await fd.read(data, offset, data.length - offset);
        if (!bytesRead) throw Error('file changed during read');
        offset += bytesRead;
      }
      const after = await fd.stat({ bigint: true });
      const linked = await lstat(target, { bigint: true });
      if (after.size !== actual.size || after.ctimeNs !== actual.ctimeNs || after.nlink !== 1n ||
          !linked.isFile() || linked.dev !== actual.dev || linked.ino !== actual.ino)
        throw Error('file changed during read');
      return data;
    } finally { await fd.close(); }
  } finally { release?.(); }
}

export async function store(file: string, bytes: Buffer, replace = false) {
  return inDirectory(path.dirname(file), true, (_, dir) => dir.store(path.basename(file), bytes, replace));
}

async function storeAt(dir: string, name: string, bytes: Buffer, replace = false) {
  validName(name);
  const target = path.join(dir, name);
  const staged = replace ? path.join(dir, randomUUID() + '.tmp') : target;
  const fd = await open(staged, 'wx', 0o600);
  try {
    await fd.writeFile(bytes);
    await fd.sync();
    const actual = await fd.stat({ bigint: true });
    const linked = await lstat(staged, { bigint: true });
    if (!linked.isFile() || !actual.ino || actual.nlink !== 1n || actual.dev !== linked.dev || actual.ino !== linked.ino)
      throw Error('unexpected artifact identity');
    if (replace) {
      await rename(staged, target);
      const published = await lstat(target, { bigint: true });
      if (!published.isFile() || published.dev !== actual.dev || published.ino !== actual.ino || published.nlink !== 1n)
        throw Error('unexpected replacement identity');
    }
  } finally { await fd.close(); }
}
