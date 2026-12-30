import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import assert from 'node:assert/strict';
import { HumanApprovalService,AuthorizedMutationGate,sha256,canonicalize } from '../dist/mission4.js';
import { store } from '../dist/storage.js';
import { transport } from './transport.mjs';
import { verifyTournament } from './verify.mjs';

const mode=process.argv[2]??'feasibility';
const compare=mode==='compare';
assert.ok(['feasibility','tournament','compare'].includes(mode));
const prior=process.argv[5];
if(compare)assert.ok((process.argv.length===4 || (process.argv.length===6 && process.argv[4]==='--check-after' &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(prior))) && /^(?:1[7-9]|2\d|3[0-2])$/.test(process.argv[3]));
else assert.ok(process.argv.length<=3);
const mib=compare?Number(process.argv[3]):null;

const git=(...args)=>execFileSync('git',args,{maxBuffer:1048576});
const head=()=>git('rev-parse','HEAD').toString().trim();
const commit=head();
const id=randomUUID(), root='artifacts/track05/'+id+'/';
const names=['api/Dockerfile','api/server.js','api/redis-client.js','api/package.json','api/package-lock.json',
  'api/LICENSE','isolated.yml','routes.yml','run.sh','package.json','package-lock.json','reward.mjs',
  'reward.test.mjs','compose.mjs','feasibility.mjs'];
if(mode==='tournament')names.push('policies.mjs','policies.test.mjs','environment.mjs','environment.test.mjs','tournament.mjs','verify.mjs');
if(compare)names.push('compare.mjs','compare.test.mjs');
const files=names.map(name=>[name,git('show',commit+':arena/'+name)]);
const commands=['set -euo pipefail','umask 077','cd /tmp','export ARENA_ID=af-'+id,
  'mkdir "$ARENA_ID"','cd "$ARENA_ID"','trap \'cd /tmp && rm -rf -- /tmp/af-'+id+'\' EXIT',
  'mkdir api'];
if(prior)commands.push(
  'export prior=af-'+prior,
  'test "$(docker context show)" = default && test -z "${DOCKER_HOST:-}" || exit 1',
  'for kind in container volume network; do flags=-q; if [[ $kind == container ]]; then flags=-aq; fi; found=$(docker "$kind" ls "$flags" --filter "label=com.docker.compose.project=$prior"); test -z "$found" || { echo FAILED prior-$kind; exit 1; }; done',
  'found=$(docker image ls -q "aftermath-arena:$prior"); test -z "$found" && test ! -e "/tmp/$prior" && test ! -L "/tmp/$prior" || { echo FAILED prior-staging-or-image; exit 1; }',
  'echo PRIOR_EMPTY');
for(const [name,data] of files){
  commands.push('echo '+data.toString('base64')+' | base64 -d > '+name,
    'echo "'+sha256(data)+'  '+name+'" | sha256sum --check --status -');
}
commands.push('timeout 1050 env -i PATH="$PATH" HOME="$PWD" CODESPACE_NAME="$CODESPACE_NAME" ARENA_ID="$ARENA_ID" bash run.sh '+mode+(compare?' '+mib:'')+' </dev/null','echo COMPLETE');
const script=commands.join('\n')+'\n';
const manifest={repository:'sahariar-nur/aftermath',codespace:'literate-space-pancake-4qrxr74wxwq5hqrr9',
  staging:'/tmp/af-'+id,files:Object.fromEntries(files.map(([name,data])=>[name,sha256(data)])),
  scriptHash:sha256(script),operations:[
    'Start only the named Codespace. Verify identity. Dispatch the reviewed script once over SSH.',
    ...(prior?['Check only for leftover project resources, image and staging from af-'+prior+' before running. Fail closed if present.']:[]),
    'Install pinned ALK with npm ci, test offline evaluator, build isolated API and run Compose with pinned Redis and Traefik.',
    compare?
      'Operator calls Groq openai/gpt-oss-20b once for a prediction from configuration facts. Future AGI receives run metadata and three synthetic outcome claims for tracing and groundedness. No credentials in sandbox. In this project only, seed one value, compare live CONFIG SET maxmemory to '+mib+' MiB vs Redis restart plus the same setting. Probe HTTP and Redis during both, restore 16 MiB and empty the store. No deployment.':
    mode==='tournament'?
      '18 trials with isolated policies. Seed fresh data. Pause Redis and/or stop API or proxy in this project only. Allow only unpause and start repairs. Grade HTTP and Redis reads, restore services and remove each trial key.':
      'Probe an absent random key, write a fresh synthetic value and compare proxy and Redis reads. Check positive and negative rewards.',
    'Remove this project, its image and staging files. Stop the named Codespace and verify Shutdown. No API credentials or host ports.'
  ]};
const plan={id,commit,createdAt:new Date().toISOString(),purpose:'Track 05 '+mode,manifest};
const planHash='sha256:'+sha256(canonicalize(plan));
const request={plan,repositoryCommit:commit,mutationManifest:manifest};
const db=root+'approval.json';
const save=(name,value)=>store(root+name+'.json',Buffer.from(JSON.stringify(value,null,2)+'\n'));
function clean(){
  assert.equal(head(),commit);
  git('diff','--exit-code','HEAD','--','arena','scripts','src','package.json','pnpm-lock.yaml');
}
if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Human terminal required');
clean();
await save('plan',{...plan,planHash});
const service=new HumanApprovalService(db,async s=>s.role==='human' && s.authenticated);
const approval=await service.issueShortCode(request,{authenticated:true,identity:'interactive-human',role:'human'},1800000);
console.log(JSON.stringify({id,commit,planHash,file:root+'plan.json'}));
const rl=createInterface({input:process.stdin,output:process.stdout});
let answer;
try {answer=(await rl.question('Enter APPROVE '+approval.token+' for this run: ')).trim()}finally{rl.close()}
assert.ok(/^APPROVE [A-Z0-9]{10}$/.test(answer),'Approval declined');
await new AuthorizedMutationGate(db).execute(request,answer.slice(8),{manifest,apply:async()=>{
  clean();
  await save('claim',{id,planHash,commit,approvalId:approval.approvalId,started:new Date().toISOString()});
  async function dispatch(){
    const states=[];
    const result=await transport({id,script,onState:message=>{states.push(message);console.log(message)}});
    const lines=result.stdout.trim().split(/\r?\n/).filter(s=>/^(?:DOCKER |Docker Compose version |v?\d+\.\d+\.|(?:sha256:)?[a-f0-9]{12,64}$|RESULT |EPISODE |SCORES |FAILED |RESIDUAL |COMPLETE$|[a-z-]+\.mjs:\d+:\d+$|[A-Z_]{3,30}$|manifest unknown|command not found|too many requests|no space left on device)/.test(s));
    if(prior && result.stdout.split(/\r?\n/).includes('PRIOR_EMPTY'))lines.unshift('PRIOR_EMPTY');
    if(compare)lines.splice(-1,0,...result.stdout.split(/\r?\n/).filter(s=>s.startsWith('COMPARISON ')));
    await save('result',{id,commit,planHash,states,exitCode:result.exitCode,lines,finished:new Date().toISOString()});
    console.log(lines.join('\n'));
    assert.equal(result.exitCode,0);
    if(prior)assert.ok(lines.includes('PRIOR_EMPTY'));
    assert.equal(lines.at(-1),'COMPLETE');
    assert.equal(result.stdout.trim().split(/\r?\n/).at(-1),'COMPLETE');
    assert.ok(lines.includes('RESIDUAL 0'));
    return lines;
  }
  if(compare){
    const {advise}=await import('./advisor.mjs');
    return advise({id,mib,files,save,dispatch,planHash});
  }
  const lines=await dispatch();
  if(mode==='tournament'){
    verifyTournament(lines.filter(s=>s.startsWith('EPISODE ')).map(s=>JSON.parse(s.slice(8))),
      JSON.parse(lines.find(s=>s.startsWith('SCORES ')).slice(7)));
    console.log('TOURNAMENT VERIFIED');
    return;
  }
  const row=JSON.parse(lines.find(s=>s.startsWith('RESULT ')).slice(7));
  assert.equal(row.actualHash,row.expectedHash);
  assert.deepEqual([row.initial,row.after,row.noop,row.write,row.wrong],[404,200,0,1,0]);
  console.log('FEASIBILITY VERIFIED');
}});
