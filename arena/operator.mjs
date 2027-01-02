import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import assert from 'node:assert/strict';
import { HumanApprovalService,AuthorizedMutationGate,sha256,canonicalize } from '../dist/mission4.js';
import { store } from '../dist/storage.js';
import { authorizedCodespace } from '../dist/mission6.js';
import { capturePolicy } from './capture.mjs';
import { verifyMatrix } from './verify.mjs';
import { options,verifyRecovery } from './rescue.mjs';
import { prepare,nominate } from './recall.mjs';
import { loadProjectEnv } from '../scripts/project-env.mjs';
import { upstream } from './upstream.mjs';
import { verifyCapacity } from './capacity-check.mjs';
import { design,parseArgs,verifyStudy } from './experiment.mjs';
import { hostModel,parseLab,planLab } from './lab-plan.mjs';
import { analyze } from './lab-report.mjs';
import { stages } from './progress.mjs';

const mode=process.argv[2]??'feasibility';
const lab=mode==='lab'?parseLab(process.argv.slice(3)):null;
const interactive=mode==='interactive'?parseArgs(process.argv.slice(3)):lab;
const compare=mode==='compare';
const rescue=mode==='rescue';
const capacity=mode==='capacity';
assert.ok(['feasibility','tournament','compare','rescue','capacity','interactive','lab'].includes(mode));
const prior=compare?process.argv[5]:undefined;
const withJudge=interactive?Boolean(interactive.policyPath):mode==='tournament'&&process.argv[3]==='--policy';
if(withJudge&&!interactive)assert.equal(process.argv.length,5);
const judgeBytes=withJudge?await capturePolicy(interactive?.policyPath??process.argv[4]):null;
const judgeHash=withJudge?sha256(judgeBytes):null;
if(compare)assert.ok((process.argv.length===4 || (process.argv.length===6 && process.argv[4]==='--check-after' &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(prior))) && /^(?:1[7-9]|2\d|3[0-2])$/.test(process.argv[3]));
else if(rescue)assert.equal(process.argv.length,4);
else if(!withJudge&&!interactive)assert.ok(process.argv.length<=3);
const mib=compare?Number(process.argv[3]):null;
const local=process.platform==='linux';
if(local && prior)throw Error('Prior Codespace checks belong to the private operator');
const transport=local?(await import('./local.mjs')).localRun:(await import('./transport.mjs')).transport;
const {providers,projectSelector}=compare?await (await import('./advisor.mjs')).localProviderPlan(!local):
  {providers:{llm:false,future:false},projectSelector:null};

const git=(...args)=>execFileSync('git',args,{maxBuffer:1048576});
const head=()=>git('rev-parse','HEAD').toString().trim();
const commit=head();
const id=randomUUID(), root='artifacts/track05/'+id+'/';
const names=['api/Dockerfile','api/server.js','api/redis-client.js','api/package.json','api/package-lock.json',
  'api/LICENSE','isolated.yml','routes.yml','run.sh','package.json','package-lock.json','reward.mjs',
  'reward.test.mjs','compose.mjs','feasibility.mjs'];
if(mode==='tournament')names.push('policies.mjs','policies.test.mjs','environment.mjs','environment.test.mjs','tournament.mjs','verify.mjs','matrix.test.mjs','worker.mjs','worker.test.mjs','worker-check.mjs');
if(interactive)names.push('tasks.mjs','tasks.test.mjs','fixture.mjs','fixture.test.mjs','test-stack.mjs','capacity-check.mjs',
  'environment.mjs','policies.mjs','rescue.mjs','interactive.mjs','interactive.test.mjs','interactive-policies.mjs',
  'experiment.mjs','interactive-run.mjs','worker.mjs','worker.test.mjs','worker-check.mjs');
if(lab)names.push('lab-plan.mjs','lab-report.mjs','lab-run.mjs','lab.mjs','lab.test.mjs',
  'experience.mjs','experience.json','experience.test.mjs','local-model.mjs','local-model.test.mjs','prerequisites.mjs',
  'claims.mjs','claims.test.mjs','groq.mjs','groq.test.mjs','bridge.mjs','bridge.test.mjs');
if(compare)names.push('compare.mjs','compare.test.mjs');
if(capacity)names.push('compare.mjs','capacity.mjs','capacity-check.mjs','capacity-check.test.mjs');
if(rescue)names.push('policies.mjs','environment.mjs','rescue.mjs','rescue-run.mjs');
const files=names.map(name=>[name,git('show',commit+':arena/'+name)]);
const study=lab?planLab(lab,judgeBytes):interactive?design(interactive,judgeBytes):null;
const modelKey=study?.groq?(await loadProjectEnv({localOnly:true})).env.GROQ_API_KEY?.trim():null;
if(modelKey)Object.assign(providers,{llm:true,order:['groq']});
if(study)files.push(['study.json',Buffer.from(JSON.stringify(study))]);
const fixture=capacity||interactive?upstream(files):null;
if(fixture)files.find(([name])=>name==='api/server.js')[1]=fixture.server;
if(withJudge)files.push(['judge.source',judgeBytes]);
const strategy=rescue?prepare(process.argv[3],git('show',commit+':docs/track05/tournament-49.json'),new Map(files)):null;
const key=rescue?(await loadProjectEnv({localOnly:true})).env.GROQ_API_KEY?.trim():null;
if(key)Object.assign(providers,{llm:true,order:['groq']});
function stage(payload){
const commands=['set -euo pipefail','umask 077','cd /tmp','export ARENA_ID=af-'+id,
  'mkdir "$ARENA_ID"','cd "$ARENA_ID"','trap \'cd /tmp && rm -rf -- /tmp/af-'+id+'\' EXIT',
  'mkdir api'];
for(const [name,data] of payload){
  commands.push('echo '+data.toString('base64')+' | base64 -d > '+name,
    'echo "'+sha256(data)+'  '+name+'" | sha256sum --check --status -');
}
const target=local?'AF_LOCAL_DOCKER=1':'CODESPACE_NAME="$CODESPACE_NAME"';
commands.push('timeout '+(mode==='tournament'||interactive?1560:1050)+' env -i PATH="$PATH" HOME="$PWD" '+target+' ARENA_ID="$ARENA_ID" bash run.sh '+mode+(compare?' '+mib:'')+(prior?' af-'+prior:withJudge?' judge':'')+(study?.groq?' 3<&0':'')+' </dev/null','echo COMPLETE');
if(study?.groq){commands.unshift('{');commands.push('exit 0','}')}
return commands.join('\n')+'\n';
}
// Bind every allowed branch before the operator sees the approval prompt.
const variants=new Map((key?[null,...options(strategy.faults)]:[null]).map(first=>{
  const payload=rescue?[...files,['strategy.json',Buffer.from(JSON.stringify({...strategy,first}))]]:files;
  return [first,stage(payload)];
}));
let script=variants.get(null);
const manifest={repository:'sahariar-nur/aftermath',codespace:local?null:authorizedCodespace(),providers,projectSelector,
  ...(fixture?{fixture:fixture.identity}:{}),
  ...(study?{study}:{}),
  ...(rescue?{strategy,permittedScriptHashes:Object.fromEntries([...variants].map(([k,s])=>[k??'offline',sha256(s)]))}:{}),
  staging:'/tmp/af-'+id,files:Object.fromEntries(files.map(([name,data])=>[name,sha256(data)])),
  scriptHash:sha256(script),operations:[
    local?'Use only the local Linux Docker daemon. Run the approved script once.':
      'Start only the named Codespace. Verify identity. Dispatch the reviewed script once over SSH.',
    ...(prior?['Check only for leftover project resources, image and staging from af-'+prior+' before running. Fail closed if present.']:[]),
    'Install pinned ALK with npm ci, test offline evaluator, build isolated API and run Compose with pinned Redis and Traefik.',
    ...(lab?['Lab v3: '+study.trials+' trial(s) per pair, '+study.count+' episodes. Frozen experience '+study.memoryVersion+
      '. Local supervised inference in isolated workers. '+(study.groq?
        (modelKey?'Groq '+study.groq.model+', at most '+study.maxRequests+' calls with public observations, action history and selected synthetic experiences. ':'Groq key absent, record unavailable. ')+
        (study.fallback?'Explicit good-policy fallback.':'No fallback.'):'No external model calls.')]:[]),
    study?
      'Interactive v2. '+study.tasks.map(t=>t.id+' ('+t.budget+' moves)').join(', ')+
      '. Policies: '+study.policies.join(', ')+'. '+(judgeHash?'Judge SHA-256 '+judgeHash+'. ':'')+
      'Check isolated workers. Seed one fresh key per episode. For selected faults only: delete the seed, halve measured Redis memory into a volatile limit, pause Redis or stop API/proxy. '+
      'Permit unpause/start, restoring 16 MiB or restoring the absent seed from its snapshot. Probe health, read, POST/GET/delete fresh keys and check Redis directly. Restore services, limit and empty database each time.':
    capacity?
      'Keyless upstream API case in isolated Compose. Seed one key, lower volatile Redis maxmemory to half its observed usage, test a second write, restore 16 MiB, retry only if absent and remove both keys. No restart.':
    rescue?
      (key?'Ask Groq for one allowlisted first move using only synthetic fault names and prior moves. ':'Keyless planning. ')+
      'Seed one key. Pause Redis or stop services as listed: '+strategy.faults.join(', ')+
      '. Inspect and probe after each repair. Allow one unpause/start per affected container, then reset and remove the key.':
    compare?
      (providers.llm?'Forecast from configuration facts in order: '+providers.order.join(' then ')+'. ':'Forecast off. ')+
      (providers.future?'Future AGI receives run metadata and synthetic claims. ':'Hosted Future AGI off. ')+
      'In this project only, seed one value, compare live CONFIG SET maxmemory to '+mib+' MiB vs Redis restart plus the same setting. Probe HTTP and Redis during both, restore 16 MiB and empty the store. No deployment.':
    mode==='tournament'?
      (withJudge?'49 trials including seven runs of the supplied JS policy, SHA-256 '+judgeHash+'. Verify worker constraints with bounded diagnostics. ':'42 trials. ')+
      'All seven fault combinations with isolated policies. Seed fresh data. Pause Redis and/or stop API or proxy in this project only. Allow only unpause and start repairs. Grade HTTP and Redis reads, restore services and remove each trial key.':
      'Probe an absent random key, write a fresh synthetic value and compare proxy and Redis reads. Check positive and negative rewards.',
    'Remove this project, its image and staging files. No API credentials or published ports in the sandbox.'+
      (local?'':' Stop the named Codespace and verify Shutdown.')
  ]};
const plan={id,commit,createdAt:new Date().toISOString(),purpose:'Track 05 '+mode,manifest};
const planHash='sha256:'+sha256(canonicalize(plan));
const request={plan,repositoryCommit:commit,mutationManifest:manifest};
const db=root+'approval.json';
const save=(name,value)=>store(root+name+'.json',Buffer.from(JSON.stringify(value,null,2)+'\n'));
function clean(){
  assert.equal(head(),commit);
  git('diff','--exit-code','HEAD','--','arena','scripts','src','package.json','pnpm-lock.yaml','judge.sh');
}
if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Human terminal required');
clean();
await save('plan',{...plan,planHash});
const service=new HumanApprovalService(db,async s=>s.role==='human' && s.authenticated);
const approval=await service.issueShortCode(request,{authenticated:true,identity:'interactive-human',role:'human'},1800000);
console.log(JSON.stringify({id,commit,planHash,file:root+'plan.json'}));
console.log(manifest.operations.join('\n'));
process.send?.({id,commit,providers});
const rl=createInterface({input:process.stdin,output:process.stdout});
let answer;
try {answer=(await rl.question('Enter APPROVE '+approval.token+' for this run: ')).trim()}finally{rl.close()}
assert.ok(/^APPROVE [A-Z0-9]{10}$/.test(answer),'Approval declined');
await new AuthorizedMutationGate(db).execute(request,answer.slice(8),{manifest,apply:async()=>{
  clean();
  await save('claim',{id,planHash,commit,approvalId:approval.approvalId,started:new Date().toISOString()});
  let proposal;
  if(rescue){
    process.send?.({phase:'planningRepair'});
    proposal=await nominate(strategy,key);
    script=variants.get(proposal.first);
    assert.equal(sha256(script),manifest.permittedScriptHashes[proposal.first??'offline']);
    console.log('First move proposal',proposal.status,proposal.model??'',proposal.first??'use measured state');
    await save('proposal',{proposal,scriptHash:sha256(script)});
    process.send?.({phase:'sandbox'});
  }
  async function dispatch(){
    const states=[];
    const result=await transport({id,script,onModel:study?.groq?hostModel(study,modelKey):undefined,onState:message=>{
      states.push(message);
      const phase=message.startsWith('phase ')?message.slice(6):null;
      if(Object.hasOwn(stages,phase)){
        console.log('• '+stages[phase]);
        process.send?.({phase});
        return;
      }
      console.log(message);
      if(message==='stopping Codespace')process.send?.({phase:'stopping'});
    }});
    const lines=result.stdout.trim().split(/\r?\n/).filter(s=>/^(?:DOCKER |Docker Compose version |v?\d+\.\d+\.|(?:sha256:)?[a-f0-9]{12,64}$|RESULT |LAB_ROW |LAB_TOTALS |TURN_RECORD |TURN_TOTALS |CAPACITY |RESCUE |COMPARISON |EPISODE |SCORES |FAILED |RESIDUAL |COMPLETE$|[a-z-]+\.mjs:\d+:\d+$|[A-Z_]{3,30}$|manifest unknown|command not found|too many requests|no space left on device)/.test(s));
    await save('result',{id,commit,planHash,states,exitCode:result.exitCode,lines,finished:new Date().toISOString()});
    console.log(lines.filter(line=>! /^(LAB_ROW|LAB_TOTALS|TURN_RECORD|TURN_TOTALS|CAPACITY|RESCUE|COMPARISON) /.test(line)).join('\n'));
    assert.equal(result.exitCode,0);
    if(prior)assert.ok(lines.includes('PRIOR_EMPTY'));
    assert.equal(lines.at(-1),'COMPLETE');
    assert.equal(result.stdout.trim().split(/\r?\n/).at(-1),'COMPLETE');
    assert.ok(lines.includes('RESIDUAL 0'));
    return lines;
  }
  if(compare){
    const {advise}=await import('./advisor.mjs');
    return advise({id,mib,files,save,dispatch,planHash,local,expectedProviders:providers,expectedProject:projectSelector});
  }
  const lines=await dispatch();
  if(lab){
    assert.ok(lines.includes('WORKER_CHECKS_PASSED'));
    const records=prefix=>lines.filter(s=>s.startsWith(prefix)).map(s=>JSON.parse(s.slice(prefix.length)));
    const episodes=records('LAB_ROW ');
    const totals=analyze(id,study,episodes);
    assert.ok(episodes.every(row=>row.valid));
    assert.deepEqual(records('LAB_TOTALS '),[totals]);
    await save('lab-v3',{id,commit,planHash,study,episodes,totals,cleanup:true});
    console.log('LAB EVIDENCE VERIFIED',root+'lab-v3.json');
    console.table(totals,['attempted','valid','wins','failures','unknown','actions','invocations','fallbacks']);
    return;
  }
  if(study){
    assert.ok(lines.includes('WORKER_CHECKS_PASSED'));
    const episodes=lines.filter(s=>s.startsWith('TURN_RECORD ')).map(s=>JSON.parse(s.slice(12)));
    const totals=verifyStudy(study,episodes);
    assert.equal(totals.invalid,0);
    assert.deepEqual(lines.filter(s=>s.startsWith('TURN_TOTALS ')).map(s=>JSON.parse(s.slice(12))),[totals]);
    await save('interactive-v2',{id,commit,planHash,study,episodes,totals,cleanup:true});
    console.log('INTERACTIVE V2 VERIFIED',totals,root+'interactive-v2.json');
    return;
  }
  if(capacity){
    const rows=lines.filter(s=>s.startsWith('CAPACITY '));
    assert.equal(rows.length,1);
    const record=JSON.parse(rows[0].slice(9));
    const verdict=verifyCapacity(record);
    await save('capacity',{id,commit,planHash,fixture:fixture.identity,record,verdict});
    console.log('CAPACITY VERIFIED',verdict);
    console.log('Health stayed green while Redis rejected a write. Restoring the limit allowed the retry. Both values were verified.');
    return;
  }
  if(rescue){
    const rows=lines.filter(s=>s.startsWith('RESCUE '));
    assert.equal(rows.length,1);
    const record=JSON.parse(rows[0].slice(7));
    const verdict=verifyRecovery(record,{...strategy,first:proposal.first});
    await save('rescue',{id,commit,planHash,strategy,proposal,record,verdict});
    console.log('RESCUE VERIFIED',verdict);
    for(const [i,p] of record.plans.entries())
      console.log('Move '+(i+1)+' from '+p.source+' → '+p.move+' · '+(record.checks[i+1].score?'value verified':'recovery unconfirmed'));
    console.log(verdict==='RECOVERED'?'All services recovered. The original value matched through HTTP and Redis.':'Recovery could not be verified.');
    return;
  }
  if(mode==='tournament'){
    const episodes=lines.filter(s=>s.startsWith('EPISODE ')).map(s=>JSON.parse(s.slice(8)));
    const totals=lines.filter(s=>s.startsWith('SCORES '));
    assert.equal(totals.length,1);
    const scores=JSON.parse(totals[0].slice(7));
    verifyMatrix(episodes,scores,judgeHash);
    if(withJudge)assert.ok(lines.includes('WORKER_CHECKS_PASSED'));
    await save('tournament',{id,commit,planHash,judgeHash,episodes,scores});
    console.log('TOURNAMENT VERIFIED');
    return;
  }
  const row=JSON.parse(lines.find(s=>s.startsWith('RESULT ')).slice(7));
  assert.equal(row.actualHash,row.expectedHash);
  assert.deepEqual([row.initial,row.after,row.noop,row.write,row.wrong],[404,200,0,1,0]);
  console.log('FEASIBILITY VERIFIED');
}});
