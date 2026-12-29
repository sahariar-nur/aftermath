import { readRegular, store } from '../dist/storage.js';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { validateMission6PushPlan, pushApprovalRoot, Mission6PushApprovalService } from '../dist/mission6-approval.js';

const root = path.resolve('.');
const [planFlag, file, idFlag, approvalId, ...rest] = process.argv.slice(2);
if (planFlag !== '--plan' || !file || idFlag !== '--approval-id' || !approvalId || rest.length)
  throw Error('usage: npm run mission6:push-execute -- --plan <push-plan.json> --approval-id <id>');
const plan = validateMission6PushPlan(JSON.parse(String(await readRegular(path.resolve(file)))));
const out = pushApprovalRoot(root, plan);
const service = new Mission6PushApprovalService(out);
const exec = promisify(execFile);
const git = async (...args) => (await exec('git',args,{cwd:root,windowsHide:true,timeout:120000})).stdout.trim();
const expected = plan.repository.replace(/\.git$/i,'');
const ref = 'refs/heads/' + plan.branch;
const readRemote = async () => {
  const sha = (await git('ls-remote',plan.remote,ref)).split(/\s+/)[0];
  if (!/^[0-9a-f]{40}$/.test(sha)) throw Error('remote SHA unavailable');
  return sha;
};
let attempted = false;
let failed = false;
const completed = await service.execute(plan, approvalId, async () => {
  for (const flags of [[],['--push']]) {
    const url = await git('remote','get-url',...flags,'--all',plan.remote);
    if (url.replace(/\.git$/i,'') !== expected) throw Error('remote repository identity mismatch');
  }
  if (await git('rev-parse','HEAD') !== plan.commit) throw Error('local HEAD differs from approved commit');
  await git('merge-base','--is-ancestor',plan.expectedPreviousRemoteSha,plan.commit);
  return readRemote();
}, async () => {
  attempted = true;
  try { await git('push',plan.remote,plan.commit + ':' + ref); }
  catch { failed = true; }
  const afterSha = await readRemote();
  if (afterSha !== plan.commit) {
    await store(path.join(out,'push-failure.json'),Buffer.from(JSON.stringify({
      status:'PUSH_NOT_COMPLETED',beforeSha:plan.expectedPreviousRemoteSha,afterSha,failed
    },null,2)));
  }
  return afterSha;
});
console.log(JSON.stringify({
  status:attempted ? 'PUSH_COMPLETED' : 'ALREADY_COMPLETED',remoteSha:completed.remoteSha,
  receipt:completed.receiptHash,evidence:path.relative(root,path.join(out,'approval-consumed.json'))
},null,2));
