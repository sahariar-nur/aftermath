import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { Mission6PushApprovalService, mission6PushPlanHash, reconcileMission6PushRemote } from '../dist/mission6-approval.js';
import { canonicalJson, sha256 } from '../dist/mission5.js';

async function setup(t) {
  const parent = path.resolve('test-tmp');
  await mkdir(parent,{recursive:true});
  const dir = await mkdtemp(path.join(parent,'push-integrity-'));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const commit = '2'.repeat(40);
  const plan = {
    schemaVersion: 1, mission: '006', kind: 'push-only', planId: randomUUID(),
    repository: 'https://github.com/sahariar-nur/aftermath.git', remote: 'origin', branch: 'main',
    expectedPreviousRemoteSha: '1'.repeat(40), commit, allowedMutation: 'git push origin ' + commit + ':refs/heads/main',
    fastForwardOnly: true, forcePush: false, scope: ['offline'], verification: ['offline'],
    preflight: { tests: 'unit' }, createdAt: new Date().toISOString()
  };
  plan.planHash = mission6PushPlanHash(plan);
  return {service:new Mission6PushApprovalService(dir),plan, receipt:path.join(dir,'approval-consumed.json'),store:path.join(dir,'approval-store.json')};
}

test('a receipt alone cannot authorize resume, completion or a new consumption',async t => {
  const {service,plan,store} = await setup(t);
  const {approvalId,token} = await service.issueShortCode(plan,'interactive-human');
  const original = await readFile(store);
  await service.consume(plan,approvalId,token);
  await writeFile(store,original);
  assert.equal(await service.reconcile(plan,plan.expectedPreviousRemoteSha,approvalId),'UNKNOWN_STOP');
  assert.equal(await service.reconcile(plan,plan.commit,approvalId),'UNKNOWN_STOP');
  await assert.rejects(service.consume(plan,approvalId),/conflicts|requires/);
  assert.deepEqual(await readFile(store),original);
  await rm(store);
  assert.equal(await service.reconcile(plan,plan.expectedPreviousRemoteSha,approvalId),'UNKNOWN_STOP');
  await assert.rejects(service.markPushCompleted(plan,plan.commit));
  assert.equal(reconcileMission6PushRemote(plan,plan.commit,null),'UNKNOWN_STOP');
});

test('explicit delegation has no publishing authority even with a matching receipt',async t => {
  const {service,plan} = await setup(t);
  const {approvalId} = await service.issueExplicitDelegation(plan,'explicit-user-directive');
  await service.consume(plan,approvalId);
  let called = false;
  await assert.rejects(service.execute(plan,approvalId,async()=>plan.expectedPreviousRemoteSha,async()=>{called=true; return plan.commit;}));
  assert.equal(called,false);
  assert.equal(await service.reconcile(plan,plan.expectedPreviousRemoteSha,approvalId),'UNKNOWN_STOP');
  await assert.rejects(service.markPushCompleted(plan,plan.commit));
});

test('resume checks approval ID, record uniqueness, identity, expiry and completion',async t => {
  const {service,plan,store,receipt} = await setup(t);
  const {approvalId,token} = await service.issueShortCode(plan,'interactive-human');
  const pending = await service.consume(plan,approvalId,token);
  const records = JSON.parse(await readFile(store,'utf8'));
  const resume = () => service.reconcile(plan,plan.expectedPreviousRemoteSha,approvalId);
  assert.equal(await resume(),'RESUME_APPROVED');
  assert.equal(await service.reconcile(plan,plan.expectedPreviousRemoteSha,randomUUID()),'UNKNOWN_STOP');
  await writeFile(store,JSON.stringify([...records,...records]));
  assert.equal(await resume(),'UNKNOWN_STOP');
  await writeFile(store,JSON.stringify([{...records[0], tokenHash:sha256('different digest')}]));
  assert.equal(await resume(),'UNKNOWN_STOP');
  await writeFile(store,JSON.stringify(records));
  const {receiptHash, ...body} = pending;
  for (const delta of [{approverIdentityReference:'human:changed'}, {consumedAt:'invalid'}, {expiresAt:body.consumedAt}, {remoteSha:plan.commit}]) {
    const changed = {...body,...delta};
    await writeFile(receipt,JSON.stringify({...changed,receiptHash:sha256(canonicalJson(changed))}));
    assert.equal(await resume(),'UNKNOWN_STOP');
  }
  await writeFile(receipt,JSON.stringify(pending));
  assert.equal(await service.reconcile(plan,plan.commit,approvalId),'COMPLETED');
  assert.equal(await resume(),'UNKNOWN_STOP');
  await rm(receipt);
  await assert.rejects(service.consume(plan,approvalId,token));
});

test('only one publication callback runs across concurrent offline attempts',async t => {
  const {service,plan} = await setup(t);
  const {approvalId,token} = await service.issueShortCode(plan,'interactive-human');
  await service.consume(plan,approvalId,token);
  let sha = plan.expectedPreviousRemoteSha;
  let writes = 0;
  const publish = id => service.execute(plan,id,async()=>sha,async()=>{
    writes++;
    await new Promise(resolve=>setTimeout(resolve,40));
    sha = plan.commit;
    return sha;
  });
  await assert.rejects(publish(randomUUID()));
  assert.equal(writes,0);
  const results = await Promise.all([publish(approvalId),publish(approvalId)]);
  assert.deepEqual(results[0],results[1]);
  assert.equal(writes,1);
  sha = plan.expectedPreviousRemoteSha;
  await assert.rejects(publish(approvalId));
  assert.equal(writes,1);
});

test('a full push store rejects growth without publishing an unreadable replacement', async t => {
  const {service,plan,store}=await setup(t);
  const original=JSON.stringify([{padding:'x'.repeat(16*1024*1024-128)}]);
  await writeFile(store,original);
  await assert.rejects(service.issueShortCode(plan,'interactive-human'),/storage byte limit/);
  assert.equal(await readFile(store,'utf8'),original);
});
