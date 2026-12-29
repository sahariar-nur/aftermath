import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { withFileLock as withLock } from './mission4.js';
import type { HeldDirectory } from './storage.js';
import path from 'node:path';
import { canonicalJson, sha256 } from './mission5.js';

const PUSH_REPOSITORY = 'https://github.com/sahariar-nur/aftermath';
const planKeys = new Set(['schemaVersion', 'mission', 'kind', 'repository', 'remote', 'branch', 'expectedPreviousRemoteSha', 'commit', 'allowedMutation', 'fastForwardOnly', 'forcePush', 'scope', 'verification', 'preflight', 'createdAt', 'planHash', 'planId']);
const hex40 = /^[0-9a-f]{40}$/i;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const iso = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));
const object = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const canonicalRepository = (value: string): string => value.replace(/\/+$/, '').replace(/\.git$/i, '');

export interface Mission6PushPlan {
  schemaVersion: 1; mission: '006'; kind: 'push-only'; repository: string; remote: 'origin'; branch: 'main';
  expectedPreviousRemoteSha: string; commit: string; allowedMutation: string; fastForwardOnly: true; forcePush: false;
  scope: string[]; verification: string[]; preflight: Record<string, string>; createdAt: string; planHash: string; planId?: string;
}
function pushBody(plan: Record<string, unknown>): Record<string, unknown> { const { planHash: _ignored, ...body } = plan; return body; }
export function mission6PushPlanHash(plan: Record<string, unknown>): string { return sha256(canonicalJson(pushBody(plan))); }
export function validateMission6PushPlan(value: unknown): Mission6PushPlan {
  if (!object(value)) throw new Error('push plan must be an object');
  const unknown = Object.keys(value).filter(key => !planKeys.has(key)); if (unknown.length) throw new Error(`push plan has unknown fields: ${unknown.join(',')}`);
  const required = ['schemaVersion', 'mission', 'kind', 'repository', 'remote', 'branch', 'expectedPreviousRemoteSha', 'commit', 'allowedMutation', 'fastForwardOnly', 'forcePush', 'scope', 'verification', 'preflight', 'createdAt', 'planHash'];
  for (const key of required) if (!(key in value)) throw new Error(`push plan missing required field: ${key}`);
  if (value.schemaVersion !== 1 || value.mission !== '006' || value.kind !== 'push-only') throw new Error('push plan discriminator is invalid');
  if (typeof value.repository !== 'string' || canonicalRepository(value.repository) !== PUSH_REPOSITORY) throw new Error('push plan repository is not the authorized repository');
  if (value.remote !== 'origin' || value.branch !== 'main') throw new Error('push plan remote or branch is not authorized');
  if (typeof value.commit !== 'string' || !hex40.test(value.commit)) throw new Error('push plan commit must be a 40-character SHA');
  if (typeof value.expectedPreviousRemoteSha !== 'string' || !hex40.test(value.expectedPreviousRemoteSha)) throw new Error('push plan expected remote SHA must be a 40-character SHA');
  if (value.allowedMutation !== `git push origin ${value.commit}:refs/heads/main`) throw new Error('push plan allowed mutation is not the exact fast-forward refspec');
  if (value.fastForwardOnly !== true || value.forcePush !== false) throw new Error('push plan must be fast-forward only and prohibit force push');
  if (!Array.isArray(value.scope) || value.scope.length === 0 || !value.scope.every(item => typeof item === 'string' && item.length > 0)) throw new Error('push plan scope is invalid');
  if (!Array.isArray(value.verification) || value.verification.length === 0 || !value.verification.every(item => typeof item === 'string' && item.length > 0)) throw new Error('push plan verification is invalid');
  if (!object(value.preflight) || Object.keys(value.preflight as Record<string, unknown>).some(key => typeof (value.preflight as Record<string, unknown>)[key] !== 'string' || !(value.preflight as Record<string, unknown>)[key])) throw new Error('push plan preflight is invalid');
  if (!iso(value.createdAt)) throw new Error('push plan createdAt is invalid');
  if (value.planId !== undefined && (typeof value.planId !== 'string' || !uuid.test(value.planId))) throw new Error('push plan planId is invalid');
  if (typeof value.planHash !== 'string' || value.planHash !== mission6PushPlanHash(value)) throw new Error('push plan hash mismatch');
  return value as unknown as Mission6PushPlan;
}
export function pushApprovalKey(plan: Mission6PushPlan): string { return plan.planId ?? plan.planHash.slice('sha256:'.length); }
export function pushApprovalRoot(projectRoot: string, plan: Mission6PushPlan): string { return path.join(projectRoot, 'artifacts', 'mission-006', 'push-approvals', pushApprovalKey(plan)); }

export interface PushApprovalRecord { schemaVersion: 1; approvalId: string; authorizationType: 'short-code' | 'explicit-user-directive'; tokenHash: string | null; planHash: string; repository: string; remote: 'origin'; branch: 'main'; commit: string; expectedPreviousRemoteSha: string; allowedMutation: string; expiresAt: string; approverIdentityReference: string; consumedAt: string | null; receiptHash?: string; }
export interface PushApprovalReceipt { schemaVersion: 1; status: 'AUTHORIZED_CONSUMED_PENDING_PUSH' | 'PUSH_COMPLETED'; approvalId: string; authorizationType: PushApprovalRecord['authorizationType']; approverIdentityReference: string; consumedAt: string; expiresAt: string; repository: string; remote: 'origin'; branch: 'main'; commit: string; expectedPreviousRemoteSha: string; allowedMutation: string; planHash: string; remoteSha?: string; receiptHash: string; recordHash?: string; }

const storeName = 'approval-store.json';
const receiptName = 'approval-consumed.json';
function bytes(data: unknown) {
  const encoded = Buffer.from(JSON.stringify(data, null, 2));
  if (encoded.length > 16 * 1024 * 1024) throw Error('push approval storage byte limit exceeded');
  return encoded;
}
type Resolution = 'COMPLETED' | 'RESUME_APPROVED' | 'UNKNOWN_STOP';

async function readJson(dir: HeldDirectory, file: string, missing: unknown): Promise<unknown> {
  try { return JSON.parse((await dir.read(file)).toString('utf8')); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return missing;
    throw error;
  }
}
async function readRecords(dir: HeldDirectory): Promise<PushApprovalRecord[]> {
  const records = await readJson(dir, storeName, []);
  if (!Array.isArray(records)) throw Error('invalid approval store');
  return records;
}
function recordMatches(record: PushApprovalRecord, plan: Mission6PushPlan): boolean {
  return record.schemaVersion === 1 && record.planHash === plan.planHash && record.repository === plan.repository &&
    record.remote === plan.remote && record.branch === plan.branch && record.commit === plan.commit &&
    record.expectedPreviousRemoteSha === plan.expectedPreviousRemoteSha && record.allowedMutation === plan.allowedMutation &&
    uuid.test(record.approvalId) && /^human:[a-f0-9]{24}$/.test(record.approverIdentityReference) &&
    iso(record.expiresAt) && (record.consumedAt === null || (iso(record.consumedAt) &&
    Date.parse(record.consumedAt) < Date.parse(record.expiresAt))) &&
    ((record.authorizationType === 'short-code' && /^sha256:[a-f0-9]{64}$/.test(record.tokenHash ?? '')) ||
     (record.authorizationType === 'explicit-user-directive' && record.tokenHash === null));
}
function receiptFor(record: PushApprovalRecord, completed = false): PushApprovalReceipt {
  if (!record.consumedAt) throw Error('missing consumption time');
  const { schemaVersion, approvalId, authorizationType, approverIdentityReference, consumedAt, expiresAt,
    repository, remote, branch, commit, expectedPreviousRemoteSha, allowedMutation, planHash } = record;
  const {receiptHash: _state, ...decision} = record;
  const body: Omit<PushApprovalReceipt,'receiptHash'> = {
    recordHash:sha256(canonicalJson(decision)),
    schemaVersion, approvalId, authorizationType, approverIdentityReference, consumedAt, expiresAt,
    repository, remote, branch, commit, expectedPreviousRemoteSha, allowedMutation, planHash,
    ...(completed ? {status:'PUSH_COMPLETED',remoteSha:commit} : {status:'AUTHORIZED_CONSUMED_PENDING_PUSH'})
  };
  return {...body, receiptHash:sha256(canonicalJson(body))};
}

export class Mission6PushApprovalService {
  constructor(private readonly root: string) {}
  private get file() { return path.join(this.root, storeName); }
  private async add(record: PushApprovalRecord) {
    await withLock(this.file, async dir => {
      const records = await readRecords(dir);
      records.push(record);
      await dir.store(storeName, bytes(records), true);
    });
  }
  private makeRecord(plan: Mission6PushPlan, authorizationType: PushApprovalRecord['authorizationType'], tokenHash: string | null, identity: string, ttlMs: number): PushApprovalRecord { return { schemaVersion: 1, approvalId: randomUUID(), authorizationType, tokenHash, planHash: plan.planHash, repository: plan.repository, remote: plan.remote, branch: plan.branch, commit: plan.commit, expectedPreviousRemoteSha: plan.expectedPreviousRemoteSha, allowedMutation: plan.allowedMutation, expiresAt: new Date(Date.now() + ttlMs).toISOString(), approverIdentityReference: `human:${sha256(identity).slice('sha256:'.length, 'sha256:'.length + 24)}`, consumedAt: null }; }
  async issueShortCode(planInput: unknown, identity: string, ttlMs = 300_000): Promise<{ approvalId: string; token: string; expiresAt: string }> { const plan = validateMission6PushPlan(planInput); if (!identity) throw new Error('human identity is required'); if (!Number.isInteger(ttlMs) || ttlMs < 1 || ttlMs > 86_400_000) throw new Error('approval expiry is outside the allowed range'); const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; let token = ''; while (token.length < 10) for (const byte of randomBytes(10)) { if (byte < 224) token += alphabet[byte % alphabet.length]; if (token.length === 10) break; } const record = this.makeRecord(plan, 'short-code', sha256(token), identity, ttlMs); await this.add(record); return { approvalId: record.approvalId, token, expiresAt: record.expiresAt }; }
  async issueExplicitDelegation(planInput: unknown, identity: string, ttlMs = 300_000): Promise<{ approvalId: string; expiresAt: string; authorizationType: 'explicit-user-directive' }> { const plan = validateMission6PushPlan(planInput); if (!identity) throw new Error('human identity is required'); if (!Number.isInteger(ttlMs) || ttlMs < 1 || ttlMs > 86_400_000) throw new Error('approval expiry is outside the allowed range'); const record = this.makeRecord(plan, 'explicit-user-directive', null, identity, ttlMs); await this.add(record); return { approvalId: record.approvalId, expiresAt: record.expiresAt, authorizationType: 'explicit-user-directive' }; }
  async consume(planInput: unknown, approvalId: string, token?: string, now = new Date()): Promise<PushApprovalReceipt> {
    const plan = validateMission6PushPlan(planInput);
    return withLock(this.file, async dir => {
      const records = await readRecords(dir);
      const matches = records.filter(r => r.approvalId === approvalId);
      const [record] = matches;
      if (matches.length !== 1 || !recordMatches(record, plan)) throw Error('push approval does not match the exact plan binding');
      const existing = await readJson(dir, receiptName, null);
      if (record.consumedAt) {
        if (existing !== null) throw Error('push approval has already been consumed');
        const recovered = receiptFor(record);
        if (record.authorizationType === 'short-code' && recovered.receiptHash !== record.receiptHash)
          throw Error('missing or completed approval cannot be replayed');
        await dir.store(receiptName,bytes(recovered));
        return recovered;
      }
      if (existing !== null || record.receiptHash !== undefined) throw Error('push approval receipt conflicts with plan');
      if (!Number.isFinite(now.getTime()) || Date.parse(record.expiresAt) <= Math.max(Date.now(),now.getTime())) throw Error('push approval has expired');
      if (record.authorizationType === 'short-code') {
        if (!token) throw Error('short-code approval requires its code');
        if (!timingSafeEqual(Buffer.from(record.tokenHash!),Buffer.from(sha256(token)))) throw Error('push approval code is invalid');
      } else if (token !== undefined) throw Error('explicit delegation does not accept a terminal code');
      record.consumedAt = now.toISOString();
      const receipt = receiptFor(record);
      // Commit the decision first. A restart can reproduce its receipt from this record.
      record.receiptHash = receipt.receiptHash;
      await dir.store(storeName,bytes(records),true);
      await dir.store(receiptName,bytes(receipt));
      return receipt;
    });
  }

  // Only short-code records authorize publication. Synthetic delegation records
  // remain readable for historical reconciliation tests but cannot reach apply.
  private async resolve(plan: Mission6PushPlan, remote: () => Promise<string>, approvalId?: string,
    apply?: () => Promise<string>): Promise<{state:Resolution; receipt?:PushApprovalReceipt}> {
    return withLock(this.file, async dir => {
      const unknown = {state:'UNKNOWN_STOP'} as const;
      const receipt = await readJson(dir, receiptName, null);
      if (!object(receipt) || !verifyMission6PushReceipt(receipt,plan) ||
          (approvalId !== undefined && receipt.approvalId !== approvalId)) return unknown;
      const records = await readRecords(dir);
      const matches = records.filter(r => r.approvalId === receipt.approvalId);
      const [record] = matches;
      if (matches.length !== 1 || !recordMatches(record,plan) || !record.consumedAt || record.authorizationType !== 'short-code') return unknown;
      const pending = receiptFor(record);
      const completed = receiptFor(record,true);
      const initial = receipt.receiptHash === pending.receiptHash && record.receiptHash === pending.receiptHash;
      // A crash between completion writes may leave a pending receipt. Only
      // independent observation of the approved commit permits finishing it.
      const finished = record.receiptHash === completed.receiptHash &&
        (receipt.receiptHash === pending.receiptHash || receipt.receiptHash === completed.receiptHash);
      if (!initial && !finished) return unknown;
      let sha = (await remote()).toLowerCase();
      if (sha === plan.expectedPreviousRemoteSha && sha !== plan.commit) {
        if (!initial || Date.now() >= Date.parse(record.expiresAt) || Date.now() < Date.parse(record.consumedAt)) return unknown;
        if (!apply) return {state:'RESUME_APPROVED',receipt:pending};
        sha = (await apply()).toLowerCase();
      }
      if (sha !== plan.commit.toLowerCase()) return unknown;
      if (initial) {
        record.receiptHash = completed.receiptHash;
        await dir.store(storeName,bytes(records),true);
      }
      if (receipt.receiptHash !== completed.receiptHash) await dir.store(receiptName,bytes(completed),true);
      return {state:'COMPLETED',receipt:completed};
    });
  }
  async execute(planInput: unknown, approvalId: string, remote: () => Promise<string>, apply: () => Promise<string>) {
    if (!approvalId) throw Error('approval ID is required');
    const result = await this.resolve(validateMission6PushPlan(planInput),remote,approvalId,apply);
    if (result.state !== 'COMPLETED' || !result.receipt) throw Error('push authorization or remote verification failed');
    return result.receipt;
  }
  async markPushCompleted(planInput: unknown, remoteSha: string): Promise<PushApprovalReceipt> {
    const plan = validateMission6PushPlan(planInput);
    if (remoteSha.toLowerCase() !== plan.commit.toLowerCase()) throw Error('remote SHA does not equal the approved commit');
    const result = await this.resolve(plan, async () => remoteSha);
    if (result.state !== 'COMPLETED' || !result.receipt) throw Error('push receipt is not resumable for this plan');
    return result.receipt;
  }
  async reconcile(planInput: unknown, remoteSha: string, approvalId?:string): Promise<Resolution> {
    return (await this.resolve(validateMission6PushPlan(planInput),async () => remoteSha,approvalId)).state;
  }
}
export function verifyMission6PushReceipt(receipt: unknown, planInput: unknown): boolean { try { const plan = validateMission6PushPlan(planInput); if (!object(receipt) || receipt.schemaVersion !== 1 || (receipt.status !== 'AUTHORIZED_CONSUMED_PENDING_PUSH' && receipt.status !== 'PUSH_COMPLETED')) return false; const copy = { ...receipt } as Record<string, unknown>; const hash = copy.receiptHash; delete copy.receiptHash; if (typeof hash !== 'string' || hash !== sha256(canonicalJson(copy))) return false; return copy.planHash === plan.planHash && copy.repository === plan.repository && copy.remote === plan.remote && copy.branch === plan.branch && copy.commit === plan.commit && copy.expectedPreviousRemoteSha === plan.expectedPreviousRemoteSha && copy.allowedMutation === plan.allowedMutation && (copy.status !== 'PUSH_COMPLETED' || copy.remoteSha === plan.commit); } catch { return false; } }
export function reconcileMission6PushRemote(planInput: unknown, remoteSha: string, receipt: unknown): 'COMPLETED' | 'RESUME_APPROVED' | 'UNKNOWN_STOP' { const plan = validateMission6PushPlan(planInput); if (!verifyMission6PushReceipt(receipt,plan)) return 'UNKNOWN_STOP'; if (remoteSha.toLowerCase() === plan.commit.toLowerCase()) return 'COMPLETED'; if (remoteSha.toLowerCase() === plan.expectedPreviousRemoteSha.toLowerCase() && object(receipt) && receipt.status === 'AUTHORIZED_CONSUMED_PENDING_PUSH' && verifyMission6PushReceipt(receipt, plan)) return 'RESUME_APPROVED'; return 'UNKNOWN_STOP'; }