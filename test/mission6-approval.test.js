import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { authorizedCodespace, codespacePin, validateMission6ExecutionPlan, mission6PlanHash } from '../dist/mission6.js';
import { mission6PushPlanHash, validateMission6PushPlan, Mission6PushApprovalService, verifyMission6PushReceipt, reconcileMission6PushRemote, pushApprovalRoot } from '../dist/mission6-approval.js';
import { canonicalJson, sha256 } from '../dist/mission5.js';

function plan(overrides = {}) {
  const base = { schemaVersion: 1, mission: '006', kind: 'push-only', planId: '123e4567-e89b-12d3-a456-426614174000', repository: 'https://github.com/sahariar-nur/aftermath.git', remote: 'origin', branch: 'main', expectedPreviousRemoteSha: '1'.repeat(40), commit: '2'.repeat(40), allowedMutation: `git push origin ${'2'.repeat(40)}:refs/heads/main`, fastForwardOnly: true, forcePush: false, scope: ['publish exact commit'], verification: ['verify remote'], preflight: { tests: 'npm test' }, createdAt: '2026-12-25T00:00:00.000Z' };
  const body = { ...base, ...overrides }; return { ...body, planHash: mission6PushPlanHash(body) };
}
const temp = () => mkdtemp(path.join(os.tmpdir(), 'aftermath-m6-push-'));

test('push and execution plans are discriminated and strict', () => {
  const execution = { schemaVersion: 1, mission: '006', kind: 'mission6-execution', runId: 'run-1', repository: 'sahariar-nur/aftermath', commit: '2'.repeat(40), authorizedCodespace: codespacePin, fixture: { name: 'fixture' }, operations: ['read'], boundedRecovery: { maxAttemptsPerOperation: 1 }, cleanup: ['cleanup'], evidenceRoot: 'artifacts/mission-006/run-1', createdAt: '2026-12-25T00:00:00.000Z' }; execution.planHash = mission6PlanHash(execution); assert.equal(validateMission6ExecutionPlan(execution).kind, 'mission6-execution'); assert.throws(() => validateMission6ExecutionPlan(plan()), /unknown fields|discriminator/);
  const p = plan(); assert.equal(validateMission6PushPlan(p).kind, 'push-only');
  assert.throws(() => validateMission6PushPlan({ ...p, kind: 'mission6-execution' }), /discriminator/);
  assert.throws(() => validateMission6PushPlan({ ...p, operations: ['git push'] }), /unknown fields/);
  assert.throws(() => validateMission6PushPlan({ ...p, branch: 'develop' }), /remote or branch/);
  assert.throws(() => validateMission6PushPlan({ ...p, repository: 'https://github.com/other/repo.git' }), /repository/);
  assert.throws(() => validateMission6PushPlan({ ...p, commit: '3'.repeat(40) }), /allowed mutation/);
  assert.throws(() => validateMission6PushPlan({ ...p, expectedPreviousRemoteSha: '3'.repeat(40) }), /hash mismatch/);
  const missing = { ...p }; delete missing.preflight; assert.throws(() => validateMission6PushPlan(missing), /missing required/);
});

test('push approval binds exact fields, stores a receipt, and rejects replay', async () => {
  const root = await temp(); const p = plan(); const service = new Mission6PushApprovalService(pushApprovalRoot(root, p)); const issued = await service.issueShortCode(p, 'human@example.test');
  const receipt = await service.consume(p, issued.approvalId, issued.token); assert.equal(receipt.status, 'AUTHORIZED_CONSUMED_PENDING_PUSH'); assert.equal(verifyMission6PushReceipt(receipt, p), true);
  await assert.rejects(() => service.consume(p, issued.approvalId, issued.token), /already been consumed/);
  const tampered = { ...receipt, branch: 'develop' }; assert.equal(verifyMission6PushReceipt(tampered, p), false);
});

test('concurrent consumption is one-time and delegated authorization is explicit', async () => {
  const root = await temp(); const p = plan(); const service = new Mission6PushApprovalService(pushApprovalRoot(root, p)); const issued = await service.issueExplicitDelegation(p, 'explicit-user-directive');
  const results = await Promise.allSettled([service.consume(p, issued.approvalId), service.consume(p, issued.approvalId)]); assert.equal(results.filter(item => item.status === 'fulfilled').length, 1); assert.equal(results.filter(item => item.status === 'rejected').length, 1);
  const receipt = results.find(item => item.status === 'fulfilled').value; assert.equal(receipt.authorizationType, 'explicit-user-directive'); assert.throws(() => validateMission6PushPlan({ ...p, operations: ['generic execution'] }), /unknown fields/);
});

test('push reconciliation distinguishes completed, resumable, and unknown states', () => {
  const p = plan(); const pending = { schemaVersion: 1, status: 'AUTHORIZED_CONSUMED_PENDING_PUSH', approvalId: 'a', authorizationType: 'explicit-user-directive', approverIdentityReference: 'human:x', consumedAt: '2026-12-25T00:00:00.000Z', expiresAt: '2026-12-25T01:00:00.000Z', repository: p.repository, remote: p.remote, branch: p.branch, commit: p.commit, expectedPreviousRemoteSha: p.expectedPreviousRemoteSha, allowedMutation: p.allowedMutation, planHash: p.planHash }; const withHash = { ...pending, receiptHash: undefined }; delete withHash.receiptHash; const receipt = { ...pending, receiptHash: sha256(canonicalJson(withHash)) };
  assert.equal(reconcileMission6PushRemote(p, p.commit, receipt), 'COMPLETED'); assert.equal(reconcileMission6PushRemote(p, p.expectedPreviousRemoteSha, receipt), 'RESUME_APPROVED'); assert.equal(reconcileMission6PushRemote(p, '3'.repeat(40), receipt), 'UNKNOWN_STOP');
});

test('crash recovery reconstructs a consumed receipt without permitting replay', async () => {
  const root = await temp(); const p = plan(); const approvalRoot = pushApprovalRoot(root, p); const service = new Mission6PushApprovalService(approvalRoot); const issued = await service.issueExplicitDelegation(p, 'explicit-user-directive');
  const store = path.join(approvalRoot, 'approval-store.json'); const records = JSON.parse(await readFile(store, 'utf8')); records[0].consumedAt = '2026-12-25T00:00:00.000Z'; await writeFile(store, JSON.stringify(records, null, 2));
  const recovered = await service.consume(p, issued.approvalId); assert.equal(recovered.status, 'AUTHORIZED_CONSUMED_PENDING_PUSH'); assert.equal(verifyMission6PushReceipt(recovered, p), true);
  await assert.rejects(() => service.consume(p, issued.approvalId), /already been consumed/);
});
test('rehashing cannot change execution identity or escape the run directory', () => {
  const base = {schemaVersion:1,mission:'006',kind:'mission6-execution',runId:'safe',commit:'2'.repeat(40),
    authorizedCodespace:codespacePin,repository:'sahariar-nur/aftermath',
    fixture:{name:'fixture'},operations:['read'],boundedRecovery:{maxAttemptsPerOperation:1},
    cleanup:['cleanup'],evidenceRoot:'artifacts/mission-006/safe',createdAt:new Date().toISOString()};
  for (const delta of [{runId:'../other'}, {repository:'other'}, {authorizedCodespace:'other'}, {evidenceRoot:'elsewhere'}]) {
    const changed = {...base,...delta};
    assert.throws(()=>validateMission6ExecutionPlan({...changed,planHash:mission6PlanHash(changed)}), /identity|target/);
  }
});

test('the owner-only Codespace resolver rejects absent, substituted and digest-only inputs', () => {
  const previous = process.env.AFTERMATH_CODESPACE;
  try {
    assert.equal(codespacePin, 'sha256:23c0ac4f78baa827e9e26a6b82409b8a091d123a26c711f3f1b75d05480cde8f');
    delete process.env.AFTERMATH_CODESPACE;
    assert.throws(authorizedCodespace, /unapproved/);
    for (const name of ['other-space', codespacePin]) {
      process.env.AFTERMATH_CODESPACE = name;
      assert.throws(authorizedCodespace, /unapproved/);
    }
  } finally {
    if (previous === undefined) delete process.env.AFTERMATH_CODESPACE;
    else process.env.AFTERMATH_CODESPACE = previous;
  }
});
