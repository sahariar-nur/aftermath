import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { appendOutputChunk, executeAllowlistedCommand } from '../dist/mission5.js';
import { Mission6PushApprovalService, mission6PushPlanHash, verifyMission6PushReceipt, reconcileMission6PushRemote } from '../dist/mission6-approval.js';

test('both capture streams retain exactly their byte budgets and report overflow', async t => {
  const limit = 10_000_000;
  const command = { argv: ['docker', 'version'], cwd: process.cwd(), timeoutMs: 600_000,
    outputLimitBytes: limit + 1, network: 'disabled' };
  // Stop at the path check even for valid settings, before Docker is called.
  const validate = changes => executeAllowlistedCommand({ ...command, ...changes }, process.cwd(),
    { authorizedRoot: path.resolve('test-tmp') });
  await assert.rejects(validate({}), /invalid output limit/);
  await assert.rejects(validate({ outputLimitBytes: 1023 }), /invalid output limit/);
  await assert.rejects(validate({ outputLimitBytes: limit, timeoutMs: 600_001 }), /invalid command timeout/);
  await assert.rejects(validate({ outputLimitBytes: 1024, timeoutMs: 99 }), /invalid command timeout/);
  await assert.rejects(validate({ outputLimitBytes: 1024, timeoutMs: 100 }), /authorized root/);
  await assert.rejects(validate({ outputLimitBytes: limit }), /authorized root/);
  const buffers = [[], []];
  const size = 65_536;
  const chunks = 256;
  for (let i = 0; i < chunks; i++) {
    for (const stream of buffers) {
      const result = appendOutputChunk(stream, Buffer.alloc(size, i), limit);
      assert.equal(result.truncated, (i + 1) * size > limit);
    }
  }
  const captured = buffers.map(parts => Buffer.concat(parts));
  for (const stream of captured) {
    assert.equal(stream.length, limit);
    assert.equal(stream.at(-1), Math.floor((limit - 1) / size));
  }
  t.diagnostic(JSON.stringify({ offeredBytes: chunks * size * 2, retainedBytes: 2 * limit,
    peakProcessRssKiB: process.resourceUsage().maxRSS, node: process.version }));
});

test('restart after interruption at the durable pending receipt preserves a single decision', async t => {
  const temp = path.resolve('test-tmp');
  await mkdir(temp, { recursive: true });
  const root = await mkdtemp(path.join(temp, 'synthetic-recovery-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const commit = '2'.repeat(40);
  const body = {
    schemaVersion: 1, mission: '006', kind: 'push-only', planId: randomUUID(),
    repository: 'https://github.com/sahariar-nur/aftermath.git', remote: 'origin', branch: 'main',
    expectedPreviousRemoteSha: '1'.repeat(40), commit, allowedMutation: 'git push origin ' + commit + ':refs/heads/main',
    fastForwardOnly: true, forcePush: false, scope: ['synthetic fixture'], verification: ['synthetic SHA'],
    preflight: { tests: 'unit' }, createdAt: new Date().toISOString()
  };
  const plan = { ...body, planHash: mission6PushPlanHash(body) };
  // Invoke only the local receipt service. Neither Git nor a network client runs.
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { Mission6PushApprovalService } from './dist/mission6-approval.js';
    const plan = JSON.parse(process.argv[1]);
    const service = new Mission6PushApprovalService(process.argv[2]);
    const issued = await service.issueShortCode(plan, 'synthetic@example.test');
    await service.consume(plan, issued.approvalId, issued.token);
    const { writeSync } = await import('node:fs');
    writeSync(1, 'checkpoint');
    process.kill(process.pid, 'SIGKILL');
  `, JSON.stringify(plan), root], { timeout: 30_000, windowsHide: true, encoding: 'utf8' });
  assert.ifError(child.error);
  if (child.stderr) t.diagnostic(child.stderr.trim());
  assert.equal(child.stdout, 'checkpoint');
  assert.ok(child.signal === 'SIGKILL' || (process.platform === 'win32' && child.status !== 0), child.stderr);
  const receipt = () => readFile(path.join(root, 'approval-consumed.json'), 'utf8');
  const pending = JSON.parse(await receipt());
  assert.equal(pending.status, 'AUTHORIZED_CONSUMED_PENDING_PUSH');
  assert.equal(verifyMission6PushReceipt(pending, plan), true);
  const service = new Mission6PushApprovalService(root);
  assert.equal(await service.reconcile(plan, '3'.repeat(40)), 'UNKNOWN_STOP');
  assert.equal(await service.reconcile(plan, plan.expectedPreviousRemoteSha), 'RESUME_APPROVED');
  assert.equal(await service.reconcile(plan, commit), 'COMPLETED');
  const completed = await receipt();
  assert.equal(JSON.parse(completed).status, 'PUSH_COMPLETED');
  assert.equal(verifyMission6PushReceipt(JSON.parse(completed), plan), true);
  assert.equal(reconcileMission6PushRemote(plan, plan.expectedPreviousRemoteSha, JSON.parse(completed)), 'UNKNOWN_STOP');
  assert.equal(await service.reconcile(plan, commit), 'COMPLETED');
  assert.equal(await receipt(), completed);
  const records = JSON.parse(await readFile(path.join(root, 'approval-store.json'), 'utf8'));
  assert.deepEqual(records.map(record => record.approvalId), [pending.approvalId]);
  assert.deepEqual((await readdir(root)).sort(), ['approval-consumed.json', 'approval-store.json']);
});
