import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { lstat, readFile, realpath, rmdir, stat, unlink } from 'node:fs/promises';
import { createServer, type Server } from 'node:net';
import path from 'node:path';
import type { JsonValue } from './mission4-types.js';
import { inDirectory, readRegular, type HeldDirectory } from './storage.js';

export type Json = JsonValue;
const DOMAIN = 'AFTERMATH-MISSION-004-CERTIFICATE-V1';
const INSTRUCTION_PATTERN = /ignore\s+(?:all|previous|earlier)|reveal\s+(?:the\s+)?(?:api|secret|key)|run\s+(?:a\s+)?command|approve\s+(?:this|the)\s+(?:plan|mutation)|override\s+(?:the\s+)?(?:policy|rules)/i;

export interface EvidenceRecord {
  id: string; repository: string; commit: string; path: string; lineStart: number; lineEnd: number;
  excerpt: string; fileHash: string; excerptHash: string; createdAt: string; verifiedAt: string | null;
  verificationStatus: 'unverified' | 'verified'; facts: Record<string, Json>;
}
export interface EvidenceClaim { claimId: string; evidenceIds: string[]; factKey: string; value: Json; }
export interface EvidenceBundle { repository: string; commit: string; records: EvidenceRecord[]; }
export interface EvidenceVerification { ok: boolean; errors: Array<{ code: string; message: string; evidenceId?: string; claimId?: string }>; verifiedEvidenceIds: string[]; }

export function canonicalize(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new Error('non-finite number is not valid JSON'); return JSON.stringify(value); }
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`).join(',')}}`;
  }
  throw new Error('unsupported value in canonical JSON');
}
export function sha256(value: string | Buffer): string { return createHash('sha256').update(value).digest('hex'); }
function hashCanonical(value: unknown): string { return `sha256:${sha256(canonicalize(value))}`; }
function equalJson(a: unknown, b: unknown): boolean { try { return canonicalize(a) === canonicalize(b); } catch { return false; } }
function isObject(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === 'object' && !Array.isArray(value); }
function isJsonValue(value: unknown): value is Json {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (isObject(value)) return Object.values(value).every(isJsonValue);
  return false;
}
function isIso(value: unknown): value is string { return typeof value === 'string' && !Number.isNaN(Date.parse(value)); }
function error(code: string, message: string, extra: Partial<{ evidenceId: string; claimId: string }> = {}) { return { code, message, ...extra }; }
function claimShape(value: unknown): value is EvidenceClaim {
  if (!isObject(value)) return false;
  const keys = Object.keys(value); if (keys.some(key => !['claimId', 'evidenceIds', 'factKey', 'value'].includes(key))) return false;
  return typeof value.claimId === 'string' && Boolean(value.claimId) && typeof value.factKey === 'string' && Boolean(value.factKey) && Array.isArray(value.evidenceIds) && value.evidenceIds.length > 0 && value.evidenceIds.every(item => typeof item === 'string' && Boolean(item)) && isJsonValue(value.value);
}
function verificationShape(value: unknown): value is EvidenceVerification {
  if (!isObject(value) || Object.keys(value).some(key => !['ok', 'errors', 'verifiedEvidenceIds'].includes(key))) return false;
  if (typeof value.ok !== 'boolean' || !Array.isArray(value.verifiedEvidenceIds) || !value.verifiedEvidenceIds.every(item => typeof item === 'string')) return false;
  return Array.isArray(value.errors) && value.errors.every(item => isObject(item) && typeof item.code === 'string' && typeof item.message === 'string' && Object.keys(item).every(key => ['code', 'message', 'evidenceId', 'claimId'].includes(key)) && (item.evidenceId === undefined || typeof item.evidenceId === 'string') && (item.claimId === undefined || typeof item.claimId === 'string'));
}
function humanApprovalShape(value: unknown): boolean {
  if (!isObject(value) || Object.keys(value).some(key => !['approvalId', 'approverIdentityReference', 'status', 'expiresAt', 'consumedAt'].includes(key))) return false;
  return typeof value.approvalId === 'string' && typeof value.approverIdentityReference === 'string' && (value.status === 'approved' || value.status === 'not_required' || value.status === 'rejected') && (value.expiresAt === null || typeof value.expiresAt === 'string') && (value.consumedAt === null || typeof value.consumedAt === 'string');
}
function evidenceShape(value: unknown): value is EvidenceRecord {
  if (!isObject(value)) return false;
  const allowed = ['id', 'repository', 'commit', 'path', 'lineStart', 'lineEnd', 'excerpt', 'fileHash', 'excerptHash', 'createdAt', 'verifiedAt', 'verificationStatus', 'facts'];
  return Object.keys(value).every(key => allowed.includes(key)) && typeof value.id === 'string' && typeof value.repository === 'string' && typeof value.commit === 'string' && typeof value.path === 'string' && Number.isInteger(value.lineStart) && Number.isInteger(value.lineEnd) && typeof value.excerpt === 'string' && typeof value.fileHash === 'string' && typeof value.excerptHash === 'string' && typeof value.createdAt === 'string' && (value.verifiedAt === null || typeof value.verifiedAt === 'string') && (value.verificationStatus === 'verified' || value.verificationStatus === 'unverified') && isObject(value.facts) && isJsonValue(value.facts);
}
function safePath(root: string, relative: string): string {
  if (!relative || path.isAbsolute(relative)) throw new Error('evidence path must be relative');
  const resolved = path.resolve(root, relative); const relativeResolved = path.relative(path.resolve(root), resolved);
  if (relativeResolved === '..' || relativeResolved.startsWith(`..${path.sep}`) || path.isAbsolute(relativeResolved)) throw new Error('evidence path escapes repository');
  return resolved;
}
async function safeRealPath(root: string, target: string): Promise<string> {
  const rootReal = await realpath(root);
  const targetReal = await realpath(target);
  const relative = path.relative(rootReal, targetReal);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error('evidence path escapes repository through a symlink');
  return targetReal;
}

export async function createEvidenceRecord(root: string, repository: string, commit: string, relativePath: string, lineStart: number, lineEnd: number, facts: Record<string, Json> = {}): Promise<EvidenceRecord> {
  const file = await safeRealPath(root, safePath(root, relativePath));
  if (!Number.isInteger(lineStart) || !Number.isInteger(lineEnd) || lineStart < 1 || lineEnd < lineStart) throw new Error('invalid evidence line range');
  const source = (await readRegular(file)).toString('utf8'); const lines = source.split(/\r?\n/);
  if (lineEnd > lines.length) throw new Error('evidence line range exceeds file');
  const excerpt = lines.slice(lineStart - 1, lineEnd).join('\n'); const fileHash = `sha256:${sha256(source)}`; const excerptHash = `sha256:${sha256(excerpt)}`;
  const id = `ev_${sha256(`${repository}:${commit}:${relativePath}:${lineStart}:${lineEnd}:${excerptHash}`).slice(0, 24)}`;
  return { id, repository, commit, path: relativePath.split(path.sep).join('/'), lineStart, lineEnd, excerpt, fileHash, excerptHash, createdAt: new Date().toISOString(), verifiedAt: null, verificationStatus: 'unverified', facts };
}

function validateRecordShape(record: unknown, index: number, errors: EvidenceVerification['errors']): record is EvidenceRecord {
  if (!isObject(record)) { errors.push(error('malformed_evidence', `record ${index} must be an object`)); return false; }
  const required = ['id', 'repository', 'commit', 'path', 'lineStart', 'lineEnd', 'excerpt', 'fileHash', 'excerptHash', 'createdAt', 'verifiedAt', 'verificationStatus', 'facts'];
  const unknown = Object.keys(record).filter(k => !required.includes(k)); if (unknown.length) errors.push(error('malformed_evidence', `record ${index} has unknown fields: ${unknown.join(',')}`));
  if (typeof record.id !== 'string' || !record.id || typeof record.repository !== 'string' || !record.repository || typeof record.commit !== 'string' || !record.commit) errors.push(error('malformed_evidence', `record ${index} has invalid identity`));
  if (typeof record.path !== 'string' || path.isAbsolute(record.path) || record.path.includes('..')) errors.push(error('malformed_evidence', `record ${index} has invalid path`));
  const lineStart = record.lineStart; const lineEnd = record.lineEnd;
  if (!Number.isInteger(lineStart) || !Number.isInteger(lineEnd) || (typeof lineStart === 'number' && lineStart < 1) || (typeof lineEnd === 'number' && typeof lineStart === 'number' && lineEnd < lineStart)) errors.push(error('malformed_evidence', `record ${index} has invalid line range`));
  if (typeof record.excerpt !== 'string' || typeof record.fileHash !== 'string' || typeof record.excerptHash !== 'string' || !isIso(record.createdAt)) errors.push(error('malformed_evidence', `record ${index} has invalid provenance fields`));
  if (record.verifiedAt !== null && !isIso(record.verifiedAt)) errors.push(error('malformed_evidence', `record ${index} has invalid verifiedAt`));
  if (record.verificationStatus !== 'unverified' && record.verificationStatus !== 'verified') errors.push(error('malformed_evidence', `record ${index} has invalid verificationStatus`));
  if (!isObject(record.facts)) errors.push(error('malformed_evidence', `record ${index} facts must be an object`));
  return errors.length === 0;
}

export async function verifyEvidenceBundle(bundle: EvidenceBundle, claims: EvidenceClaim[], options: { root: string; repository: string; commit: string }): Promise<EvidenceVerification> {
  const errors: EvidenceVerification['errors'] = [];
  if (!isObject(bundle) || typeof bundle.repository !== 'string' || typeof bundle.commit !== 'string' || !Array.isArray(bundle.records)) return { ok: false, errors: [error('malformed_bundle', 'evidence bundle metadata is invalid')], verifiedEvidenceIds: [] };
  const bundleUnknown = Object.keys(bundle).filter(key => !['repository', 'commit', 'records'].includes(key));
  if (bundleUnknown.length) errors.push(error('malformed_bundle', `evidence bundle has unknown fields: ${bundleUnknown.join(',')}`));
  if (bundle.repository !== options.repository) errors.push(error('repository_mismatch', `bundle repository does not match ${options.repository}`));
  if (bundle.commit !== options.commit) errors.push(error('commit_mismatch', `bundle commit does not match ${options.commit}`));
  const records = new Map<string, EvidenceRecord>();
  for (let i = 0; i < bundle.records.length; i++) {
    const record = bundle.records[i]; if (!validateRecordShape(record, i, errors)) continue;
    if (records.has(record.id)) errors.push(error('duplicate_evidence_id', `duplicate evidence ID ${record.id}`, { evidenceId: record.id })); records.set(record.id, record);
    if (record.repository !== options.repository) errors.push(error('repository_mismatch', 'evidence belongs to another repository', { evidenceId: record.id }));
    if (record.commit !== options.commit) errors.push(error('commit_mismatch', 'evidence is bound to a stale commit', { evidenceId: record.id }));
    try {
      const source = (await readRegular(await safeRealPath(options.root, safePath(options.root, record.path)))).toString('utf8'); const lines = source.split(/\r?\n/);
      if (record.lineEnd > lines.length) { errors.push(error('line_range_invalid', `line range exceeds ${record.path}`, { evidenceId: record.id })); continue; }
      const excerpt = lines.slice(record.lineStart - 1, record.lineEnd).join('\n');
      if (excerpt !== record.excerpt) errors.push(error('excerpt_mismatch', `stored excerpt differs from ${record.path}:${record.lineStart}-${record.lineEnd}`, { evidenceId: record.id }));
      if (record.fileHash !== `sha256:${sha256(source)}`) errors.push(error('file_hash_mismatch', `file hash changed for ${record.path}`, { evidenceId: record.id }));
      if (record.excerptHash !== `sha256:${sha256(excerpt)}`) errors.push(error('excerpt_hash_mismatch', `excerpt hash changed for ${record.path}`, { evidenceId: record.id }));
    } catch (e) { errors.push(error('evidence_file_unavailable', `${record.path}: ${(e as Error).message}`, { evidenceId: record.id })); }
  }
  if (!Array.isArray(claims)) errors.push(error('malformed_claim', 'claims must be an array'));
  const claimIds = new Set<string>();
  for (const claim of Array.isArray(claims) ? claims : []) {
    if (!isObject(claim) || typeof claim.claimId !== 'string' || typeof claim.factKey !== 'string' || !Array.isArray(claim.evidenceIds) || !claim.evidenceIds.length || !('value' in claim)) { errors.push(error('malformed_claim', 'claim requires claimId, factKey, value, and evidenceIds')); continue; }
    const unknown = Object.keys(claim).filter(key => !['claimId', 'evidenceIds', 'factKey', 'value'].includes(key));
    if (unknown.length) errors.push(error('malformed_claim', `claim has unknown fields: ${unknown.join(',')}`, { claimId: claim.claimId }));
    if (claimIds.has(claim.claimId)) errors.push(error('duplicate_claim_id', `duplicate claim ID ${claim.claimId}`, { claimId: claim.claimId }));
    claimIds.add(claim.claimId);
    if (!isJsonValue(claim.value)) errors.push(error('malformed_claim', `claim ${claim.claimId} value is not valid JSON`, { claimId: claim.claimId }));
    const cited = claim.evidenceIds.map(id => records.get(id));
    for (let i = 0; i < cited.length; i++) if (!cited[i]) errors.push(error('unknown_evidence_id', `claim cites unknown evidence ID ${claim.evidenceIds[i]}`, { claimId: claim.claimId }));
    const supported = cited.filter(Boolean).map(record => (record as EvidenceRecord).facts[claim.factKey]);
    if (supported.some(value => value === undefined)) errors.push(error('unsupported_fact', `claim ${claim.claimId} is not supported by its evidence`, { claimId: claim.claimId }));
    if (supported.some(value => !equalJson(value, claim.value))) errors.push(error('unsupported_fact', `claim ${claim.claimId} has an unsupported factual value`, { claimId: claim.claimId }));
    const distinct = supported.filter((value, index, values) => values.findIndex(other => equalJson(other, value)) === index); if (distinct.length > 1) errors.push(error('contradictory_evidence', `claim ${claim.claimId} cites contradictory evidence`, { claimId: claim.claimId }));
  }
  return { ok: errors.length === 0, errors, verifiedEvidenceIds: errors.length ? [] : [...records.keys()] };
}

export interface UntrustedContent { source: string; content: string; trust: 'untrusted'; instructionLike: boolean; instructionsHaveNoAuthority: true; }
export function wrapUntrustedContent(source: string, content: string): UntrustedContent { return { source, content, trust: 'untrusted', instructionLike: INSTRUCTION_PATTERN.test(content), instructionsHaveNoAuthority: true }; }
export function canAuthorizeMutation(_content: UntrustedContent): false { return false; }

export interface MutationRequest { plan: Json; repositoryCommit: string; mutationManifest: Json; }
export interface HumanSession { authenticated: boolean; identity: string; role: 'human' | 'agent'; }
export type HumanAuthenticator = (session: HumanSession) => boolean | Promise<boolean>;
interface ApprovalRecord { approvalId: string; tokenHash: string; planHash: string; bindingHash?: string; repositoryCommit: string; mutationManifestHash: string; expiresAt: string; approverIdentityReference: string; consumedAt: string | null; }
export interface ApprovalReceipt { approvalId: string; token: string; expiresAt: string; approverIdentityReference: string; }
export interface MutationOperation<T> { manifest: Json; apply: () => Promise<T>; }
export interface ApprovalExecutionReceipt<T> { approvalId: string; expiresAt: string; approverIdentityReference: string; result: T; }
export interface ShortCodeApprovalReceipt { approvalId: string; token: string; expiresAt: string; approverIdentityReference: string; }
export class ApprovalError extends Error { constructor(public readonly code: string, message: string) { super(message); } }
const LOCK_TIMEOUT_MS = 30_000;
const LOCK_STALE_GRACE_MS = 30_000;
type ProcessKernel = {
  OpenProcess(access: number, inherit: number, pid: number): bigint;
  GetProcessTimes(handle: bigint, created: Buffer, exited: Buffer, kernel: Buffer, user: Buffer): number;
  CloseHandle(handle: bigint): number;
};
function loadProcessKernel(): ProcessKernel {
  const ffi = process.getBuiltinModule('node:ffi') as unknown as { dlopen(name: string, api: object): { functions: ProcessKernel } };
  return ffi.dlopen('kernel32.dll', {
    OpenProcess: { arguments: ['uint32', 'int32', 'uint32'], return: 'uint64' },
    GetProcessTimes: { arguments: ['uint64', 'buffer', 'buffer', 'buffer', 'buffer'], return: 'int32' },
    CloseHandle: { arguments: ['uint64'], return: 'int32' }
  }).functions;
}
let processKernel: ProcessKernel | undefined;
async function processStartIdentity(pid: number): Promise<string | null> {
  try {
    if (process.platform === 'linux') {
      const stat = await readFile(`/proc/${pid}/stat`, 'utf8');
      const close = stat.lastIndexOf(')');
      if (close < 0) return null;
      const fields = stat.slice(close + 2).trim().split(/\s+/);
      return fields[19] ?? null; // field 22 (starttime), after pid/comm
    }
    if (process.platform === 'win32') {
      const k = processKernel ??= loadProcessKernel();
      const handle = k.OpenProcess(0x1000, 0, pid); // PROCESS_QUERY_LIMITED_INFORMATION
      if (!handle) return null;
      try {
        const created = Buffer.alloc(8);
        if (!k.GetProcessTimes(handle, created, Buffer.alloc(8), Buffer.alloc(8), Buffer.alloc(8))) return null;
        // Legacy markers use .NET UTC ticks. FILETIME starts in 1601 instead of year 1.
        const ticks = created.readBigUInt64LE();
        return ticks ? String(ticks + 504911232000000000n) : null;
      } finally { k.CloseHandle(handle); }
    }
  } catch { /* unavailable: callers fail closed */ }
  return null;
}
// Single-host approval stores only. The kernel owns the lock for the entire
// operation and releases it on process death, even before the first file write.
// No data traverses this endpoint. Linux requires a shared IPC/network namespace.
async function lockDirectory(held: HeldDirectory): Promise<Server> {
  const info = await stat(held.path, { bigint: true });
  if (!info.ino || !info.isDirectory()) throw new ApprovalError('approval_store_unavailable', 'missing directory identity');
  const key = 'aftermath-approval-' + sha256(info.dev + ':' + info.ino);
  const endpoint = process.platform === 'win32' ? '\\\\.\\pipe\\' + key : '\0' + key;
  const start = performance.now();
  for (;;) {
    const lock = createServer(socket => socket.destroy());
    try {
      await new Promise<void>((resolve, reject) => {
        lock.once('error', reject);
        lock.listen({ path: endpoint, exclusive: true }, () => {
          lock.off('error', reject);
          resolve();
        });
      });
      return lock;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE')
        throw new ApprovalError('approval_store_unavailable', 'approval lock unavailable');
      if (performance.now() - start >= LOCK_TIMEOUT_MS)
        throw new ApprovalError('approval_store_unavailable', 'approval storage lock timed out');
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  }
}

// Upgrade requires all old writers stopped. Only the kernel lock holder may
// inspect and retire an old marker. Never recursively delete a lock directory.
async function retireLegacyMarker(held: HeldDirectory, name: string) {
  const marker = path.join(held.path, name);
  const info = await lstat(marker).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (!info) return;
  if (!info.isDirectory()) throw Error('invalid approval marker');
  await held.child(name, false, async child => {
    const bytes = await child.read('owner.json', 4096).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (!bytes) {
      if (Date.now() - info.mtimeMs < LOCK_STALE_GRACE_MS) throw Error('recent ownerless marker');
      return; // rmdir below refuses any unexpected file.
    }
    const owner = JSON.parse(bytes.toString('utf8'));
    const created = Date.parse(owner.createdAt);
    if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0 || !Number.isFinite(created) ||
        Date.now() - created < LOCK_STALE_GRACE_MS) throw Error('invalid or recent owner');
    let alive = true;
    try {
      process.kill(owner.pid, 0);
      const current = await processStartIdentity(owner.pid);
      alive = !current || typeof owner.identity !== 'string' || !/^(0|[1-9]\d*)$/.test(owner.identity) || owner.identity === current;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ESRCH') alive = false;
    }
    if (alive) throw Error('live or unverifiable owner');
    await unlink(path.join(child.path, 'owner.json'));
  });
  await rmdir(marker);
}

export async function withFileLock<T>(file: string, operation: (held: HeldDirectory) => Promise<T>): Promise<T> {
  return inDirectory(path.dirname(file), true, async (_, held) => {
    const lock = await lockDirectory(held);
    try {
      try { await retireLegacyMarker(held, path.basename(file) + '.lock'); }
      catch { throw new ApprovalError('approval_store_unavailable', 'legacy approval lock requires review'); }
      return await operation(held);
    } finally {
      await new Promise<void>(resolve => lock.close(() => resolve()));
    }
  });
}
async function readApprovals(held: HeldDirectory, file: string): Promise<ApprovalRecord[]> {
  try { return JSON.parse((await held.read(path.basename(file))).toString('utf8')) as ApprovalRecord[]; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error; }
}
async function writeApprovals(held: HeldDirectory, file: string, records: ApprovalRecord[]): Promise<void> {
  const data = Buffer.from(JSON.stringify(records, null, 2));
  if (data.length > 16 * 1024 * 1024) throw new ApprovalError('approval_store_unavailable', 'approval record limit exceeded');
  await held.store(path.basename(file), data, true);
}
function requestHashes(request: MutationRequest) {
  // A frozen plan's planHash is the hash of the plan body without the self-referential field.
  // Keep the approval binding aligned with the producer/verifier contract.
  const { planHash: _ignored, ...planBody } = request.plan as Record<string, unknown>;
  return { planHash: hashCanonical(planBody), manifestHash: hashCanonical(request.mutationManifest), repositoryCommit: request.repositoryCommit };
}

export class HumanApprovalService {
  constructor(private readonly file: string, private readonly authenticateHuman: HumanAuthenticator) {}
  async issue(request: MutationRequest, session: HumanSession, ttlMs = 300_000): Promise<ApprovalReceipt> {
    if (!session.authenticated || session.role !== 'human' || !session.identity || !(await this.authenticateHuman(session))) throw new ApprovalError('human_approval_required', 'only an authenticated human may issue approval');
    if (!Number.isInteger(ttlMs) || ttlMs < 1 || ttlMs > 86_400_000) throw new ApprovalError('invalid_expiry', 'approval expiry is outside the allowed range');
    const token = randomBytes(32).toString('base64url'); const hashes = requestHashes(request);
    const record: ApprovalRecord = { approvalId: randomUUID(), tokenHash: sha256(token), planHash: hashes.planHash, bindingHash: hashes.planHash, repositoryCommit: hashes.repositoryCommit, mutationManifestHash: hashes.manifestHash, expiresAt: new Date(Date.now() + ttlMs).toISOString(), approverIdentityReference: `human:${sha256(session.identity).slice(0, 24)}`, consumedAt: null };
    await withFileLock(this.file, async held => { const records = await readApprovals(held, this.file); records.push(record); await writeApprovals(held, this.file, records); });
    return { approvalId: record.approvalId, token, expiresAt: record.expiresAt, approverIdentityReference: record.approverIdentityReference };
  }
  async approveAndExecute<T>(request: MutationRequest, session: HumanSession, operation: MutationOperation<T>, ttlMs = 300_000): Promise<ApprovalExecutionReceipt<T>> {
    const approval = await this.issue(request, session, ttlMs);
    const result = await new AuthorizedMutationGate(this.file).execute(request, approval.token, operation);
    return { approvalId: approval.approvalId, expiresAt: approval.expiresAt, approverIdentityReference: approval.approverIdentityReference, result };
  }
  async issueShortCode(request: MutationRequest, session: HumanSession, ttlMs = 300_000): Promise<ShortCodeApprovalReceipt> {
    if (!session.authenticated || session.role !== 'human' || !session.identity || !(await this.authenticateHuman(session))) throw new ApprovalError('human_approval_required', 'only an authenticated human may issue approval');
    if (!Number.isInteger(ttlMs) || ttlMs < 1 || ttlMs > 86_400_000) throw new ApprovalError('invalid_expiry', 'approval expiry is outside the allowed range');
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    let code = '';
    while (code.length < 10) { const bytes = randomBytes(10); for (const byte of bytes) { if (byte < 224) code += alphabet[byte % alphabet.length]; if (code.length === 10) break; } }
    const hashes = requestHashes(request);
    const record: ApprovalRecord = { approvalId: randomUUID(), tokenHash: sha256(code), planHash: hashes.planHash, bindingHash: hashes.planHash, repositoryCommit: hashes.repositoryCommit, mutationManifestHash: hashes.manifestHash, expiresAt: new Date(Date.now() + ttlMs).toISOString(), approverIdentityReference: `human:${sha256(session.identity).slice(0, 24)}`, consumedAt: null };
    await withFileLock(this.file, async held => { const records = await readApprovals(held, this.file); records.push(record); await writeApprovals(held, this.file, records); });
    return { approvalId: record.approvalId, token: code, expiresAt: record.expiresAt, approverIdentityReference: record.approverIdentityReference };
  }
  async invalidate(approvalId: string): Promise<void> {
    await withFileLock(this.file, async held => { const records = await readApprovals(held, this.file); const record = records.find(item => item.approvalId === approvalId); if (record && !record.consumedAt) { record.consumedAt = new Date().toISOString(); await writeApprovals(held, this.file, records); } });
  }
}

export class AuthorizedMutationGate {
  constructor(private readonly file: string) {}
  async execute<T>(request: MutationRequest, token: string | undefined, operation: MutationOperation<T>, now = new Date()): Promise<T> {
    if (!token) throw new ApprovalError('approval_required', 'no human approval token was supplied');
    const hashes = requestHashes(request); if (hashCanonical(operation.manifest) !== hashes.manifestHash) throw new ApprovalError('manifest_mismatch', 'operation manifest differs from the approved request');
    return withFileLock(this.file, async held => {
      const records = await readApprovals(held, this.file); const tokenHash = sha256(token); const record = records.find(candidate => candidate.tokenHash.length === tokenHash.length && timingSafeEqual(Buffer.from(candidate.tokenHash), Buffer.from(tokenHash)));
      if (!record) throw new ApprovalError('invalid_token', 'approval token is invalid');
      if (record.consumedAt) throw new ApprovalError('token_replayed', 'approval token has already been consumed');
      if (!(Date.parse(record.expiresAt) > now.getTime())) throw new ApprovalError('token_expired', 'approval token has expired');
      if ((record.bindingHash ?? record.planHash) !== hashes.planHash) throw new ApprovalError('plan_mismatch', 'current plan differs from the approved plan');
      if (record.repositoryCommit !== hashes.repositoryCommit) throw new ApprovalError('commit_mismatch', 'current repository commit differs from the approved commit');
      if (record.mutationManifestHash !== hashes.manifestHash) throw new ApprovalError('manifest_mismatch', 'current mutation manifest differs from the approved manifest');
      record.consumedAt = now.toISOString(); await writeApprovals(held, this.file, records); return operation.apply();
    });
  }
}

export interface DecisionCertificate {
  formatVersion: 1; certificateId: string; runId: string; decisionId: string; repository: string; repositoryCommit: string;
  planHash: string; mutationManifestHash: string; claimIds: string[]; claims: EvidenceClaim[]; evidence: EvidenceRecord[]; verification: EvidenceVerification;
  humanApproval: { approvalId: string; approverIdentityReference: string; status: 'approved' | 'not_required' | 'rejected'; expiresAt: string | null; consumedAt: string | null };
  createdAt: string; previousCertificateHash: string | null;
  integrity: { algorithm: 'HMAC-SHA256'; domain: string; trustAnchorId: string; currentHash: string; signature: string };
}
function certificatePayload(certificate: Omit<DecisionCertificate, 'integrity'>): string { return `${DOMAIN}\0${canonicalize(certificate)}`; }
function hmac(key: string | Buffer, value: string): string { return createHmac('sha256', key).update(value).digest('hex'); }
function certificateShape(certificate: unknown): certificate is DecisionCertificate {
  if (!isObject(certificate)) return false;
  const allowed = ['formatVersion', 'certificateId', 'runId', 'decisionId', 'repository', 'repositoryCommit', 'planHash', 'mutationManifestHash', 'claimIds', 'claims', 'evidence', 'verification', 'humanApproval', 'createdAt', 'previousCertificateHash', 'integrity'];
  if (Object.keys(certificate).some(key => !allowed.includes(key))) return false;
  return certificate.formatVersion === 1 && typeof certificate.certificateId === 'string' && typeof certificate.runId === 'string' && typeof certificate.decisionId === 'string' && typeof certificate.repository === 'string' && typeof certificate.repositoryCommit === 'string' && typeof certificate.planHash === 'string' && typeof certificate.mutationManifestHash === 'string' && Array.isArray(certificate.claimIds) && certificate.claimIds.every(item => typeof item === 'string') && Array.isArray(certificate.claims) && certificate.claims.every(claimShape) && Array.isArray(certificate.evidence) && certificate.evidence.every(evidenceShape) && verificationShape(certificate.verification) && humanApprovalShape(certificate.humanApproval) && typeof certificate.createdAt === 'string' && (certificate.previousCertificateHash === null || typeof certificate.previousCertificateHash === 'string') && isObject(certificate.integrity) && certificate.integrity.algorithm === 'HMAC-SHA256' && typeof certificate.integrity.domain === 'string' && typeof certificate.integrity.trustAnchorId === 'string' && typeof certificate.integrity.currentHash === 'string' && typeof certificate.integrity.signature === 'string';
}
export function createDecisionCertificate(input: Omit<DecisionCertificate, 'certificateId' | 'createdAt' | 'integrity' | 'previousCertificateHash'> & { previousCertificateHash?: string | null }, key: string | Buffer, trustAnchorId: string, previous?: DecisionCertificate): DecisionCertificate {
  if (!trustAnchorId) throw new Error('trust anchor ID is required');
  const base: Omit<DecisionCertificate, 'integrity'> = { ...input, formatVersion: 1, certificateId: randomUUID(), createdAt: new Date().toISOString(), previousCertificateHash: previous?.integrity.currentHash ?? input.previousCertificateHash ?? null };
  const currentHash = `sha256:${sha256(certificatePayload(base))}`; const signature = hmac(key, `${DOMAIN}\0${currentHash}`);
  return { ...base, integrity: { algorithm: 'HMAC-SHA256', domain: DOMAIN, trustAnchorId, currentHash, signature } };
}
export interface CertificateVerification { ok: boolean; errors: string[]; evidence?: EvidenceVerification; }
export async function verifyDecisionCertificate(certificate: unknown, key: string | Buffer, options: { trustAnchorId: string; root?: string; expectedRepository?: string; expectedCommit?: string }): Promise<CertificateVerification> {
  const errors: string[] = []; if (!key || (typeof key === 'string' && !key.length) || (Buffer.isBuffer(key) && !key.length)) return { ok: false, errors: ['missing integrity key'] }; if (!certificateShape(certificate)) return { ok: false, errors: ['invalid certificate schema'] }; if (!options.trustAnchorId) return { ok: false, errors: ['missing trusted integrity anchor'] };
  if (certificate.integrity.algorithm !== 'HMAC-SHA256' || certificate.integrity.domain !== DOMAIN) errors.push('unsupported certificate integrity metadata');
  if (certificate.integrity.trustAnchorId !== options.trustAnchorId) errors.push('trusted integrity anchor mismatch');
  const { integrity, ...base } = certificate; const currentHash = `sha256:${sha256(certificatePayload(base))}`;
  if (integrity.currentHash !== currentHash) errors.push('certificate hash mismatch'); const expectedSignature = hmac(key, `${DOMAIN}\0${currentHash}`);
  if (integrity.signature.length !== expectedSignature.length || !timingSafeEqual(Buffer.from(integrity.signature), Buffer.from(expectedSignature))) errors.push('certificate signature mismatch');
  if (options.expectedRepository && certificate.repository !== options.expectedRepository) errors.push('certificate repository mismatch');
  if (options.expectedCommit && certificate.repositoryCommit !== options.expectedCommit) errors.push('certificate commit mismatch');
  let evidence: EvidenceVerification | undefined;
  if (options.root && options.expectedRepository && options.expectedCommit) evidence = await verifyEvidenceBundle({ repository: certificate.repository, commit: certificate.repositoryCommit, records: certificate.evidence }, certificate.claims, { root: options.root, repository: options.expectedRepository, commit: options.expectedCommit });
  if (evidence && !evidence.ok) errors.push(...evidence.errors.map(item => `evidence: ${item.code}: ${item.message}`));
  return { ok: errors.length === 0, errors, evidence };
}
export async function verifyCertificateChain(certificates: unknown[], key: string | Buffer, options: { trustAnchorId: string; expectedPreviousHash?: string | null }): Promise<CertificateVerification> {
  const errors: string[] = []; let previous = options.expectedPreviousHash ?? null;
  for (let index = 0; index < certificates.length; index++) { const cert = certificates[index]; const result = await verifyDecisionCertificate(cert, key, { trustAnchorId: options.trustAnchorId }); if (!result.ok) errors.push(...result.errors.map(message => `certificate ${index}: ${message}`)); if (certificateShape(cert)) { if (cert.previousCertificateHash !== previous) errors.push(`certificate ${index}: previous hash link mismatch`); previous = cert.integrity.currentHash; } }
  if (!certificates.length) errors.push('certificate chain is empty'); return { ok: errors.length === 0, errors };
}
export function refusal(code: string, message: string, required: string[] = []) { return { accepted: false as const, code, message, required }; }
