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
  if (!name || name === '.' || name === '..' || (kernel && (/[<>:"|?*\x00-\x1f]|[. ]$/.test(name) ||
      /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i.test(name)))) throw Error('unsafe artifact name');
}

// Open one component at a time. FILE_LIST_DIRECTORY participates in sharing.
// BACKUP_SEMANTICS | OPEN_REPARSE_POINT, share READ and WRITE for child renames, never DELETE.
function pinWindows(name: string) {
  const k = kernel!;
  const h = k.CreateFileW(Buffer.from(name + '\0', 'utf16le'), 0x81, 3, 0n, 3, 0x02200000, 0n);
  if (h === 0xffffffffffffffffn) throw Error('directory pin failed');
  const info = Buffer.alloc(52);
  if (!k.GetFileInformationByHandle(h, info) || (info.readUInt32LE() & 0x410) !== 0x10) {
    k.CloseHandle(h);
    throw Error('destination escapes through symlink or reparse point');
  }
  return () => { k.CloseHandle(h); };
}

export async function inDirectory<T>(dir: string, create: boolean, work: (held: string) => Promise<T>): Promise<T> {
  const full = path.resolve(dir);
  let held = path.parse(full).root;
  if (kernel ? !/^[a-z]:\\$/i.test(held) : process.platform !== 'linux') throw Error('unsupported storage root');
  const releases: Array<() => void | Promise<void>> = [];
  try {
    for (const part of full.slice(held.length).split(path.sep).filter(Boolean)) {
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
    return await work(held);
  } finally {
    for (const release of releases.reverse()) await release();
  }
}

export async function readRegular(file: string, limit = 16 * 1024 * 1024) {
  return inDirectory(path.dirname(file), false, async dir => {
    const name = path.basename(file);
    validName(name);
    const target = path.join(dir, name);
    const before = await lstat(target, { bigint: true });
    if (!before.isFile() || before.nlink !== 1n) throw Error('unsafe file or symlink');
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
      if (after.size !== actual.size || after.ctimeNs !== actual.ctimeNs || after.nlink !== 1n)
        throw Error('file changed during read');
      return data;
    } finally { await fd.close(); }
  });
}

export async function store(file: string, bytes: Buffer, replace = false) {
  return inDirectory(path.dirname(file), true, async dir => {
    const name = path.basename(file);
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
    } finally { await fd.close(); }
    if (replace) await rename(staged, target);
  });
}
