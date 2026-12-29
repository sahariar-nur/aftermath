import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {projectEvaluations} from '../scripts/mission8-export.mjs';

const read=file=>readFile(new URL('../'+file,import.meta.url),'utf8');
const data=JSON.parse(await read('web/investigation.json'));

test('clean checkout preserves the reviewed Mission 005 trace, including both graph spans and the miss',async()=>{
  assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'),
    '2bfb53749f56b1988e5311ed22df9ad223b4a169d102261ad616089a103e0111');
  const history=await read('docs/MISSION-005.md');
  assert.ok(history.includes(data.runId) && history.includes(data.trace.project));
  assert.equal(data.trace.project,'aftermath-mission-002');
  assert.deepEqual(data.trace.spans.map(s=>[s.name,s.depth]),[
    ['mission5.tool.graph',0],['mission5.tool.graph',0],['mission5.tool.evidence',0],
    ['mission5.tool.impact',0],['mission5.model.prediction',0],['OpenAI Chat Completions',1]
  ]);
  assert.deepEqual([data.model.predicted,data.model.status],[200,'MISSED']);
  assert.equal(data.sources.length,13);
  for(const source of data.sources) assert.match(source.sha256,/^[a-f0-9]{64}$/);
});

test('the staged alternative kept Redis online in a different fixture from the 3503 ms outage',async()=>{
  const replay=JSON.parse(await read('web/replay.json'));
  assert.equal(replay.runs[0].outageMs,3503);
  assert.ok(replay.runs.every(run=>run.id!==data.runId));
  assert.equal(data.fixture,'nginx-nodejs-redis');
  assert.deepEqual(data.phases.map(p=>[p.phase,p.stopRedis,p.before,p.after,p.curlExit,p.redisState]),[
    ['baseline',true,200,502,0,'exited'],['proposed-change',true,200,null,28,'exited'],
    ['safe-alternative',false,200,200,0,'running']
  ]);
  assert.deepEqual(data.phases[2].startup,['Redis','PONG','web1 + web2','HTTP 81 + 82','Nginx']);
});

test('hosted checks count expected rejections and refuse mismatched or duplicated evaluator records',()=>{
  const {runId,evaluations}=data;
  assert.deepEqual(evaluations.map(c=>c.score),[1,0,1,0,0,1]);
  // Test fixture derived from the public projections. Raw provider results stay private.
  const report={runId,hostedOnly:true,total:6,passed:6,failed:0,blocked:0,
    cases:evaluations.map(({scenario:scenarioId,metric:name,score,expected,id})=>({
      runId,scenarioId,score,expected,correlation:{runId,scenarioId},
      status:'PASS',hostedStatus:'COMPLETED',hostedEvaluationId:id,
      hostedResponse:{eval_results:[{name,eval_id:id,output:score}]}
    }))};
  assert.deepEqual(projectEvaluations(report),evaluations);
  const altered=structuredClone(report);
  altered.cases[1].hostedResponse.eval_results[0].output='Passed';
  assert.throws(()=>projectEvaluations(altered),assert.AssertionError);
  assert.throws(()=>projectEvaluations({...report,hostedOnly:false}),assert.AssertionError);
  report.cases[2]=report.cases[0];
  assert.throws(()=>projectEvaluations(report),assert.AssertionError);
});
