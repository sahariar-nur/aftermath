import {execFileSync} from 'node:child_process';
import {readRegular,store} from '../dist/storage.js';
import {canonicalize,sha256} from '../dist/mission4.js';
import {mission6PlanHash,validateMission6ExecutionPlan} from '../dist/mission6.js';
import {executionBody,mutationManifest} from './mission6-manifest.mjs';

const id = process.argv[2];
if (!/^[a-f0-9-]{36}$/.test(id ?? '')) throw Error('invalid run ID');
const root = 'artifacts/mission-006/';
const plan = validateMission6ExecutionPlan(JSON.parse(String(await readRegular(root+'plans/'+id+'.json'))));
const head = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if (plan.runId !== id || plan.commit !== head || plan.planHash !== mission6PlanHash(executionBody(id,head,plan.createdAt)))
  throw Error('execution manifest mismatch');
execFileSync('git',['diff','--quiet','HEAD','--','scripts','src','package.json','pnpm-lock.yaml']);
const dir = root+id+'/approval/';
const receipt = JSON.parse(String(await readRegular(dir+'approval-consumed.json')));
const bytes = await readRegular(dir+'approval-store.json');
const record = JSON.parse(String(bytes)).find(r=>r.approvalId===receipt.approvalId);
const manifest = sha256(canonicalize(mutationManifest(plan)));
if (!record || receipt.status !== 'APPROVED_PENDING_EXECUTION' || receipt.runId !== id ||
    receipt.commit !== head || record.repositoryCommit !== head || receipt.storeHash !== sha256(bytes) ||
    receipt.planHash !== plan.planHash || record.planHash !== plan.planHash ||
    receipt.mutationManifestHash !== manifest || record.mutationManifestHash !== 'sha256:' + manifest ||
    !record.consumedAt || record.consumedAt !== receipt.consumedAt ||
    !(Date.parse(record.expiresAt) > Date.now()) || receipt.expiresAt !== record.expiresAt)
  throw Error('execution receipt mismatch or expired');
await store(dir+'execution-claimed.json',Buffer.from(JSON.stringify({id,head,planHash:plan.planHash,claimedAt:new Date().toISOString()})));
console.log('EXECUTION_CLAIMED',id,head);
