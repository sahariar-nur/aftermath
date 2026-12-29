import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {executionBody,mutationManifest,validateRuntimePlan,claimRuntime} from '../scripts/mission6-manifest.mjs';
import {mission6PlanHash} from '../dist/mission6.js';
import {HumanApprovalService,AuthorizedMutationGate,canonicalize,sha256} from '../dist/mission4.js';

const head='e'.repeat(40);
function planForTest() {
  const body=executionBody(randomUUID(),head,new Date().toISOString());
  return {...body,planHash:mission6PlanHash(body)};
}
test('runtime policy rejects substitutions even with a recomputed hash',()=>{
  const plan=planForTest();
  assert.equal(validateRuntimePlan(plan,head),plan);
  for(const change of [p=>p.fixture.commit='b'.repeat(40),p=>p.boundedRecovery.timeoutMinutes++,
    p=>p.cleanup.pop(),p=>p.operations.reverse(),p=>p.authorizedCodespace='other',p=>p.evidenceRoot='../tmp']){
    const next=structuredClone(plan);
    change(next);
    next.planHash=mission6PlanHash(next);
    assert.throws(()=>validateRuntimePlan(next,head),/manifest/);
  }
});
test('claim requires human consumption, exact identity, unexpired receipt and a single winner',async()=>{
  await mkdir('test-tmp',{recursive:true});
  const dir=await mkdtemp('test-tmp/claim-');
  const file=dir+'/approval-store.json', receiptPath=dir+'/approval-consumed.json';
  const plan=planForTest(), manifest=mutationManifest(plan);
  const request={plan,repositoryCommit:head,mutationManifest:manifest};
  const approval=await new HumanApprovalService(file,async session=>session.role==='human').issueShortCode(request,{identity:'test',authenticated:true,role:'human'});
  await assert.rejects(claimRuntime(plan,head,dir),{code:'ENOENT'});
  await new AuthorizedMutationGate(file).execute(request,approval.token,{manifest,apply:async()=>{
    const bytes=await readFile(file);
    const [record]=JSON.parse(String(bytes));
    const receipt={status:'APPROVED_PENDING_EXECUTION',runId:plan.runId,commit:head,planHash:plan.planHash,
      storeHash:sha256(bytes),mutationManifestHash:sha256(canonicalize(manifest)),approvalId:approval.approvalId,
      approverIdentityReference:record.approverIdentityReference,consumedAt:record.consumedAt,expiresAt:record.expiresAt};
    await writeFile(receiptPath,JSON.stringify({...receipt,storeHash:'changed'}));
  }});
  await assert.rejects(claimRuntime(plan,head,dir),/mismatch/);
  {
    const receipt=JSON.parse(await readFile(receiptPath,'utf8'));
    receipt.storeHash=sha256(await readFile(file));
    await writeFile(receiptPath,JSON.stringify(receipt));
  }
  await assert.rejects(claimRuntime(plan,head,dir,Date.parse(approval.expiresAt)),/expired/);
  const claims=await Promise.allSettled([claimRuntime(plan,head,dir),claimRuntime(plan,head,dir)]);
  assert.equal(claims.filter(c=>c.status==='fulfilled').length,1);
  assert.equal(claims.find(c=>c.status==='rejected').reason.code,'EEXIST');
});

test('staging accepts only exact reviewed inputs', async()=>{
  const {verifiedInput,approvedFiles}=await import('../scripts/mission6-manifest.mjs');
  assert.equal(Object.keys(approvedFiles).length,6);
  for(const name of ['api/package.json','api/package-lock.json','scripts/mission6-demo.sh']){
    const file=name.replace('api/','scripts/mission6-fixture/');
    const bytes=await readFile(file);
    assert.equal(verifiedInput(name,bytes),bytes);
    bytes[0]^=1;
    assert.throws(()=>verifiedInput(name,bytes),/unexpected/);
  }
  assert.throws(()=>verifiedInput('api/other.js',Buffer.alloc(0)),/unexpected/);
});
