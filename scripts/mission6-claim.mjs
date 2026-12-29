import {execFileSync} from 'node:child_process';
import {readRegular,store} from '../dist/storage.js';
import {validateMission6ExecutionPlan} from '../dist/mission6.js';
import {claimRuntime,approvedFiles,verifiedInput} from './mission6-manifest.mjs';

const id = process.argv[2];
if (!/^[a-f0-9-]{36}$/.test(id ?? '')) throw Error('invalid run ID');
const root = 'artifacts/mission-006/';
const plan = validateMission6ExecutionPlan(JSON.parse(String(await readRegular(root+'plans/'+id+'.json'))));
const head = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if (plan.runId !== id) throw Error('incorrect run path');
execFileSync('git',['diff','--quiet','HEAD','--','scripts','src','package.json','pnpm-lock.yaml']);
const dir = root+id+'/approval/';
// Build the exact transfer set in memory before consuming the one-time claim.
const files = Object.keys(approvedFiles).map(name => {
  const fixture = name.endsWith('.js');
  const source = name.startsWith('api/') ? 'scripts/mission6-fixture/'+name.slice(4) : name;
  const args = fixture
    ? ['-C','fixtures/docker-multi-container-demo','show',plan.fixture.commit+':'+name]
    : ['show',head+':'+source];
  return [name,verifiedInput(name,execFileSync('git',args))];
});
await claimRuntime(plan,head,dir);
const staging = root+id+'/staging/';
for (const [name,bytes] of files) await store(staging+name,bytes);
const checks = files.map(([name]) => approvedFiles[name]+'  '+name).join('\n')+'\n';
await store(staging+'inputs.sha256',Buffer.from(checks));
console.log('EXECUTION_CLAIMED',id,head);
