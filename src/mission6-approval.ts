import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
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

export interface PushApprovalRecord { schemaVersion: 1; approvalId: string; authorizationType: 'short-code' | 'explicit-user-directive'; tokenHash: string | null; planHash: string; repository: string; remote: 'origin'; branch: 'main'; commit: string; expectedPreviousRemoteSha: string; allowedMutation: string; expiresAt: string; approverIdentityReference: string; consumedAt: string | null; }
export interface PushApprovalReceipt { schemaVersion: 1; status: 'AUTHORIZED_CONSUMED_PENDING_PUSH' | 'PUSH_COMPLETED'; approvalId: string; authorizationType: PushApprovalRecord['authorizationType']; approverIdentityReference: string; consumedAt: string; expiresAt: string; repository: string; remote: 'origin'; branch: 'main'; commit: string; expectedPreviousRemoteSha: string; allowedMutation: string; planHash: string; remoteSha?: string; receiptHash: string; }

async function withLock<T>(file: string, fn: () => Promise<T>): Promise<T> {
  const lock = `${file}.lock`; const owner = path.join(lock, 'owner.json'); const token = randomUUID(); const started = Date.now(); await mkdir(path.dirname(file), { recursive: true });
  while (true) {
    try { await mkdir(lock); await writeFile(owner, JSON.stringify({ pid: process.pid, token }), { mode: 0o600 }); break; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      try { const prior = JSON.parse(await readFile(owner, 'utf8')) as { pid?: number }; let alive = false; if (typeof prior.pid === 'number') { try { process.kill(prior.pid, 0); alive = true; } catch {} } if (!alive) await rm(lock, { recursive: true, force: true }); }
      catch (inspectError) { if ((inspectError as NodeJS.ErrnoException).code !== 'ENOENT') throw inspectError; }
      if (Date.now() - started > 30_000) throw new Error('push approval lock timed out'); await new Promise(resolve => setTimeout(resolve, 25));
    }
  }
  try { return await fn(); }
  finally { try { const current = JSON.parse(await readFile(owner, 'utf8')) as { token?: string }; if (current.token === token) await rm(lock, { recursive: true, force: true }); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; } }
}
async function readRecords(file: string): Promise<PushApprovalRecord[]> { try { const value = JSON.parse(await readFile(file, 'utf8')); if (!Array.isArray(value)) throw new Error('push approval store must be an array'); return value as PushApprovalRecord[]; } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error; } }
async function writeRecords(file: string, records: PushApprovalRecord[]): Promise<void> { const temp = `${file}.${randomUUID()}.tmp`; await mkdir(path.dirname(file), { recursive: true }); await writeFile(temp, JSON.stringify(records, null, 2), { mode: 0o600 }); await rename(temp, file); }
function recordMatches(record: PushApprovalRecord, plan: Mission6PushPlan): boolean { return record.schemaVersion === 1 && record.planHash === plan.planHash && record.repository === plan.repository && record.remote === plan.remote && record.branch === plan.branch && record.commit === plan.commit && record.expectedPreviousRemoteSha === plan.expectedPreviousRemoteSha && record.allowedMutation === plan.allowedMutation; }
function withReceiptHash(receipt: Omit<PushApprovalReceipt, 'receiptHash'>): PushApprovalReceipt { return { ...receipt, receiptHash: sha256(canonicalJson(receipt)) }; }

async function writeReceiptAtomic(file: string, receipt: PushApprovalReceipt, createOnly = false): Promise<void> {
  const temp = `${file}.${randomUUID()}.tmp`; await mkdir(path.dirname(file), { recursive: true });
  if (createOnly) { await writeFile(file, JSON.stringify(receipt, null, 2), { flag: 'wx', mode: 0o600 }); return; }
  await writeFile(temp, JSON.stringify(receipt, null, 2), { mode: 0o600 }); await rename(temp, file);
}export class Mission6PushApprovalService {
  constructor(private readonly root: string) {}
  private store(plan: Mission6PushPlan): string { return path.join(this.root, 'approval-store.json'); }
  private receiptPath(plan: Mission6PushPlan): string { return path.join(this.root, 'approval-consumed.json'); }
  private makeRecord(plan: Mission6PushPlan, authorizationType: PushApprovalRecord['authorizationType'], tokenHash: string | null, identity: string, ttlMs: number): PushApprovalRecord { return { schemaVersion: 1, approvalId: randomUUID(), authorizationType, tokenHash, planHash: plan.planHash, repository: plan.repository, remote: plan.remote, branch: plan.branch, commit: plan.commit, expectedPreviousRemoteSha: plan.expectedPreviousRemoteSha, allowedMutation: plan.allowedMutation, expiresAt: new Date(Date.now() + ttlMs).toISOString(), approverIdentityReference: `human:${sha256(identity).slice('sha256:'.length, 'sha256:'.length + 24)}`, consumedAt: null }; }
  async issueShortCode(planInput: unknown, identity: string, ttlMs = 300_000): Promise<{ approvalId: string; token: string; expiresAt: string }> { const plan = validateMission6PushPlan(planInput); if (!identity) throw new Error('human identity is required'); if (!Number.isInteger(ttlMs) || ttlMs < 1 || ttlMs > 86_400_000) throw new Error('approval expiry is outside the allowed range'); const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; let token = ''; while (token.length < 10) for (const byte of randomBytes(10)) { if (byte < 224) token += alphabet[byte % alphabet.length]; if (token.length === 10) break; } const record = this.makeRecord(plan, 'short-code', sha256(token), identity, ttlMs); await withLock(this.store(plan), async () => { const records = await readRecords(this.store(plan)); records.push(record); await writeRecords(this.store(plan), records); }); return { approvalId: record.approvalId, token, expiresAt: record.expiresAt }; }
  async issueExplicitDelegation(planInput: unknown, identity: string, ttlMs = 300_000): Promise<{ approvalId: string; expiresAt: string; authorizationType: 'explicit-user-directive' }> { const plan = validateMission6PushPlan(planInput); if (!identity) throw new Error('human identity is required'); if (!Number.isInteger(ttlMs) || ttlMs < 1 || ttlMs > 86_400_000) throw new Error('approval expiry is outside the allowed range'); const record = this.makeRecord(plan, 'explicit-user-directive', null, identity, ttlMs); await withLock(this.store(plan), async () => { const records = await readRecords(this.store(plan)); records.push(record); await writeRecords(this.store(plan), records); }); return { approvalId: record.approvalId, expiresAt: record.expiresAt, authorizationType: 'explicit-user-directive' }; }
  async consume(planInput: unknown, approvalId: string, token?: string, now = new Date()): Promise<PushApprovalReceipt> {
    const plan = validateMission6PushPlan(planInput); if (!approvalId) throw new Error('approval ID is required');
    return withLock(this.store(plan), async () => {
      const records = await readRecords(this.store(plan)); const record = records.find(item => item.approvalId === approvalId);
      if (!record || !recordMatches(record, plan)) throw new Error('push approval does not match the exact plan binding');
      let existing: PushApprovalReceipt | null = null; try { existing = JSON.parse(await readFile(this.receiptPath(plan), 'utf8')) as PushApprovalReceipt; } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      if (record.consumedAt) { if (existing) throw new Error('push approval has already been consumed'); const recovered = withReceiptHash({ schemaVersion: 1, status: 'AUTHORIZED_CONSUMED_PENDING_PUSH', approvalId, authorizationType: record.authorizationType, approverIdentityReference: record.approverIdentityReference, consumedAt: record.consumedAt, expiresAt: record.expiresAt, repository: plan.repository, remote: plan.remote, branch: plan.branch, commit: plan.commit, expectedPreviousRemoteSha: plan.expectedPreviousRemoteSha, allowedMutation: plan.allowedMutation, planHash: plan.planHash }); await writeReceiptAtomic(this.receiptPath(plan), recovered, true); return recovered; }
      if (existing) { if (!verifyMission6PushReceipt(existing, plan) || existing.approvalId !== approvalId || existing.status !== 'AUTHORIZED_CONSUMED_PENDING_PUSH') throw new Error('push approval receipt conflicts with plan'); record.consumedAt = existing.consumedAt; await writeRecords(this.store(plan), records); return existing; }
      if (Date.parse(record.expiresAt) <= now.getTime()) throw new Error('push approval has expired');
      if (record.authorizationType === 'short-code') { if (!token) throw new Error('short-code approval requires its code'); const expected = record.tokenHash ?? ''; const actual = sha256(token); if (expected.length !== actual.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(actual))) throw new Error('push approval code is invalid'); } else if (token !== undefined) throw new Error('explicit delegation does not accept a terminal code');
      const consumedAt = now.toISOString(); const receipt = withReceiptHash({ schemaVersion: 1, status: 'AUTHORIZED_CONSUMED_PENDING_PUSH', approvalId, authorizationType: record.authorizationType, approverIdentityReference: record.approverIdentityReference, consumedAt, expiresAt: record.expiresAt, repository: plan.repository, remote: plan.remote, branch: plan.branch, commit: plan.commit, expectedPreviousRemoteSha: plan.expectedPreviousRemoteSha, allowedMutation: plan.allowedMutation, planHash: plan.planHash });
      await writeReceiptAtomic(this.receiptPath(plan), receipt, true); record.consumedAt = consumedAt; await writeRecords(this.store(plan), records); return receipt;
    });
  }
  async markPushCompleted(planInput: unknown, remoteSha: string): Promise<PushApprovalReceipt> { const plan = validateMission6PushPlan(planInput); if (!hex40.test(remoteSha) || remoteSha.toLowerCase() !== plan.commit.toLowerCase()) throw new Error('remote SHA does not equal the approved commit'); return withLock(this.store(plan), async () => { const receipt = JSON.parse(await readFile(this.receiptPath(plan), 'utf8')) as PushApprovalReceipt; if (!verifyMission6PushReceipt(receipt, plan) || receipt.status !== 'AUTHORIZED_CONSUMED_PENDING_PUSH') throw new Error('push receipt is not resumable for this plan'); const completed = withReceiptHash({ ...receipt, status: 'PUSH_COMPLETED', remoteSha }); await writeReceiptAtomic(this.receiptPath(plan), completed); return completed; }); }  async reconcile(planInput: unknown, remoteSha: string): Promise<'COMPLETED' | 'RESUME_APPROVED' | 'UNKNOWN_STOP'> { const plan = validateMission6PushPlan(planInput); let receipt: PushApprovalReceipt | null = null; try { receipt = JSON.parse(await readFile(this.receiptPath(plan), 'utf8')) as PushApprovalReceipt; } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; } if (remoteSha.toLowerCase() === plan.commit.toLowerCase()) { if (receipt?.status === 'AUTHORIZED_CONSUMED_PENDING_PUSH') await this.markPushCompleted(plan, remoteSha); return 'COMPLETED'; } if (remoteSha.toLowerCase() === plan.expectedPreviousRemoteSha.toLowerCase() && receipt?.status === 'AUTHORIZED_CONSUMED_PENDING_PUSH') return 'RESUME_APPROVED'; return 'UNKNOWN_STOP'; }
}
export function verifyMission6PushReceipt(receipt: unknown, planInput: unknown): boolean { try { const plan = validateMission6PushPlan(planInput); if (!object(receipt) || receipt.schemaVersion !== 1 || (receipt.status !== 'AUTHORIZED_CONSUMED_PENDING_PUSH' && receipt.status !== 'PUSH_COMPLETED')) return false; const copy = { ...receipt } as Record<string, unknown>; const hash = copy.receiptHash; delete copy.receiptHash; if (typeof hash !== 'string' || hash !== sha256(canonicalJson(copy))) return false; return copy.planHash === plan.planHash && copy.repository === plan.repository && copy.remote === plan.remote && copy.branch === plan.branch && copy.commit === plan.commit && copy.expectedPreviousRemoteSha === plan.expectedPreviousRemoteSha && copy.allowedMutation === plan.allowedMutation && (copy.status !== 'PUSH_COMPLETED' || copy.remoteSha === plan.commit); } catch { return false; } }
export function reconcileMission6PushRemote(planInput: unknown, remoteSha: string, receipt: unknown): 'COMPLETED' | 'RESUME_APPROVED' | 'UNKNOWN_STOP' { const plan = validateMission6PushPlan(planInput); if (remoteSha.toLowerCase() === plan.commit.toLowerCase()) return 'COMPLETED'; if (remoteSha.toLowerCase() === plan.expectedPreviousRemoteSha.toLowerCase() && verifyMission6PushReceipt(receipt, plan)) return 'RESUME_APPROVED'; return 'UNKNOWN_STOP'; }