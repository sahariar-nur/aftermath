// Offline verification against the retained Mission 005 gate. No provider calls.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {readRegular, store} from '../dist/storage.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const runId='0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0';
const summaryHash='4412766cdb2557a4414f335a60f36e79130cdfc6c4d1d301b4477b6b08b185d6';
const sha=data=>createHash('sha256').update(data).digest('hex');

export function projectTrace(record, model) {
  const {receipt,projectName,projectId,traceId}=record;
  const {trace,observation_spans:roots,summary}=receipt.body.result;
  assert.equal(record.runId,runId);
  assert.equal(receipt.status,200);
  assert.equal(receipt.body.status,true);
  assert.equal(receipt.requestedTraceId,trace.id);
  assert.equal(trace.id.replaceAll('-',''),traceId);
  assert.equal(trace.project,projectId);
  assert.equal(projectName,'aftermath-mission-002');
  const spans=[];
  function visit({observation_span:span,children},parent) {
    assert.equal(span.trace,trace.id);
    if(parent) assert.equal(span.parent_span_id,parent.id);
    else assert.equal(span.span_attributes.run_id,runId);
    assert.ok(!spans.length || spans.at(-1).start<=span.start_time);
    spans.push({name:span.name,start:span.start_time,depth:parent?1:0});
    for(const child of children) visit(child,span);
  }
  for(const entry of roots) visit(entry);
  assert.equal(spans.length,summary.total_spans);
  assert.deepEqual(spans.map(s=>s.name),['mission5.tool.graph','mission5.tool.graph',
    'mission5.tool.evidence','mission5.tool.impact','mission5.model.prediction','OpenAI Chat Completions']);
  const prediction=roots[4].observation_span;
  assert.equal(prediction.span_attributes.provider,model.provider);
  assert.equal(prediction.span_attributes.model,model.model);
  const call=roots[4].children[0].observation_span;
  assert.equal(call.output.id,model.responseId);
  assert.equal(call.output.choices[0].message.content,model.text);
  assert.equal(call.status,'OK');
  return {id:traceId,project:projectName,spans};
}

export function projectEvaluations(report) {
  assert.equal(report.runId,runId);
  assert.equal(report.hostedOnly,true);
  assert.deepEqual([report.total,report.passed,report.failed,report.blocked],[6,6,0,0]);
  const cases=report.cases.map(c=>{
    assert.equal(c.runId,runId);
    assert.deepEqual(c.correlation,{runId,scenarioId:c.scenarioId});
    assert.equal(c.hostedStatus,'COMPLETED');
    assert.equal(c.status,'PASS');
    const [raw]=c.hostedResponse.eval_results;
    assert.equal(raw.eval_id,c.hostedEvaluationId);
    assert.match(raw.eval_id,/^[a-f0-9-]{36}$/);
    const score=raw.output==='Passed'?1:raw.output==='Failed'?0:raw.output;
    assert.ok(score===0 || score===1);
    assert.equal(c.score,score);
    assert.equal(c.expected,score?'PASS':'FAIL');
    return {scenario:c.scenarioId,metric:raw.name,expected:c.expected,score,id:raw.eval_id};
  });
  assert.equal(cases.length,6);
  assert.equal(new Set(cases.map(c=>c.id)).size,6);
  assert.equal(new Set(cases.map(c=>c.scenario)).size,6);
  return cases;
}

function projectPhase(raw,observation,manifest) {
  const {phase,stopRedis,stdout}=raw;
  assert.equal(observation.runId,runId);
  assert.equal(observation.phase,phase);
  assert.equal(raw.projectName,manifest.composeProject);
  assert.equal(stopRedis,manifest.commands.stopRedis!==null);
  assert.equal(raw.exitCode,0);
  for(const key of ['stdout','stderr']){
    const hash='sha256:'+sha(raw[key]);
    assert.equal(raw[key+'Hash'],hash);
    assert.equal(observation[key+'Hash'],hash);
  }
  const statuses=Array.from(stdout.matchAll(/^HTTP_STATUS=(\d{3})$/gm),m=>Number(m[1])||null);
  assert.equal(statuses.length,2);
  const [before,after]=statuses;
  const codes=stdout.match(/^EXIT_CODES up=0 .* prehttp=0 redisstop=(NA|0) postps=0 .* posthttp=(\d+) down=0 overall=0$/m);
  assert.equal(codes[1],stopRedis?'0':'NA');
  const curlExit=Number(codes[2]);
  const {facts}=observation;
  assert.deepEqual([before,after,curlExit],[facts.httpStatusBeforeRedisStop,
    facts.httpStatusAfterRedisStop,facts.httpRequestExitCodeAfterRedisStop]);
  const services=stdout.split('---POST_PS')[1].split('---POST_RESTARTS')[0].trim().split('\n').map(line=>JSON.parse(line));
  assert.ok(services.every(s=>s.Project===raw.projectName && s.State==='running'));
  assert.deepEqual(services.map(s=>s.Service).sort(),stopRedis?['nginx','web1','web2']:['nginx','redis','web1','web2']);
  assert.equal(facts.redisState,stopRedis?'exited':'running');
  const result={phase,stopRedis,before,after,curlExit,redisState:facts.redisState};
  if(!stopRedis){
    assert.match(raw.command,/up -d --build redis .*redis-cli ping .*PONG.*up -d --build web1 web2 .*:81\/.*:82\/.*up -d nginx .*\$redisready .*\$web1ready \$web2ready .*up=1/);
    result.startup=['Redis','PONG','web1 + web2','HTTP 81 + 82','Nginx'];
  }
  return result;
}

export async function investigation() {
  const sources=[];
  async function load(path) {
    const bytes=await readRegular(root+'evidence/mission5/gate/'+runId+'/'+path,262144);
    sources.push({path,sha256:sha(bytes)});
    if(path==='run-summary.json') assert.equal(sha(bytes),summaryHash,'historical gate summary changed');
    return JSON.parse(String(bytes));
  }
  const summary=await load('run-summary.json');
  assert.equal(summary.runId,runId);
  const plan=await load('plan.json');
  const provenance=await load('fixture-provenance.json');
  for(const item of [plan,provenance]){
    assert.equal(item.runId,runId);
    assert.equal(item.commit,summary.prediction.commit);
  }
  assert.equal(provenance.provenance,summary.prediction.snapshotId);
  assert.equal(provenance.fixture,'nginx-nodejs-redis');
  const receipt=await load('future-agi/receipt.json');
  // Avoid printing private captures in assertion failures.
  assert.ok(isDeepStrictEqual(receipt.receipt,summary.receipt),'trace differs from retained summary');
  assert.equal(receipt.projectName,summary.futureProjectName);
  assert.equal(receipt.traceId,summary.traceId);
  const {modelResult}=summary;
  assert.ok(isDeepStrictEqual(await load('model-prediction.json'),{runId,...modelResult}),'model result differs');
  const comparison=await load('comparison.json');
  assert.equal(comparison.runId,runId);
  assert.deepEqual(comparison.modelComparison,summary.modelComparison);
  const trace=projectTrace(receipt,modelResult);
  const model={provider:modelResult.provider,model:modelResult.model,predicted:Number(modelResult.text),status:comparison.modelComparison.status};
  const report=await load('evaluations/evaluation-results.json');
  assert.ok(isDeepStrictEqual(report,summary.evaluationReport),'hosted report differs from retained summary');
  const evaluations=projectEvaluations(report);
  const phases=[];
  for(const raw of [summary.baseline,summary.proposedResult,summary.alternative]){
    assert.ok(isDeepStrictEqual(await load(raw.phase+'/remote-output.json'),raw),'phase differs from retained summary');
    const obs=await load(raw.phase+'/observation.json');
    if(raw.phase==='proposed-change') assert.equal(obs.observationId,comparison.observationId);
    phases.push(projectPhase(raw,obs,plan.mutationManifest.phases[raw.phase]));
  }
  return {runId,commit:plan.commit,fixture:provenance.fixture,trace,model,evaluations,phases,sources};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const data=await investigation();
  const digest=sha(JSON.stringify(data));
  assert.equal(digest,'2bfb53749f56b1988e5311ed22df9ad223b4a169d102261ad616089a103e0111','unexpected evidence projection');
  const path=root+'web/investigation.json';
  if(process.argv[2]==='--write') await store(path,Buffer.from(JSON.stringify(data,null,2)+'\n'),true);
  assert.deepEqual(JSON.parse(String(await readRegular(path))),data,'stale investigation');
  console.log('Verified archived trace, 6 hosted expectations and 3 sandbox phases. SHA-256 '+digest);
}
