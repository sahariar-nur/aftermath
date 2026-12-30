import test from 'node:test';
import assert from 'node:assert/strict';
import {forecastToken,evaluateRun,requireKeys} from '../arena/advisor.mjs';
import {startTrace} from '../arena/observe.mjs';

test('operator requires all four nonblank settings before a live run',()=>{
  const fixture={FI_PROJECT_NAME:'unit',FI_API_KEY:'unit',FI_SECRET_KEY:'unit',GROQ_API_KEY:'unit'};
  assert.doesNotThrow(()=>requireKeys(fixture));
  for(const field of Object.keys(fixture)){
    for(const value of [undefined,null,false,1,{},'','  \t']){
      const env={...fixture,[field]:value};
      if(value===undefined)delete env[field];
      assert.throws(()=>requireKeys(env),/Missing operator configuration/);
    }
  }
});

test('each missing trace setting prevents tracing before the provider is loaded',async()=>{
  const id='00000000-0000-4000-8000-000000000001';
  for(const field of ['FI_PROJECT_NAME','FI_API_KEY','FI_SECRET_KEY']){
    const env={FI_PROJECT_NAME:'unit',FI_API_KEY:'unit',FI_SECRET_KEY:'unit'};
    delete env[field];
    await assert.rejects(startTrace({id,env}),/configuration missing/);
  }
});

const choice=content=>({finish_reason:'stop',message:{content}});
test('non-text model responses abstain without throwing',()=>{
  for(const content of [false,0,{},['SAFE'],{text:'SAFE'}])
    assert.equal(forecastToken({choices:[choice(content)]}),'UNKNOWN');
});
test('contradictory choices cannot authorize a headline about the model prediction',()=>{
  assert.equal(forecastToken({choices:[choice('SAFE'),choice('UNSAFE')]}),'UNKNOWN');
  assert.equal(forecastToken({choices:{0:choice('SAFE')}}),'UNKNOWN');
});

test('a timed-out control or malformed result cannot count as agreement',async()=>{
  const data={mib:19,proposed:{health:200,http:404}};
  const verdict={verdict:'BLOCK',alternative:'IN_PLACE',successfulSamples:3};
  let calls=0;
  const run=async()=>{
    calls++;
    if(calls===1)return {eval_results:[{output:1}]};
    if(calls===2)throw Error('unit transport timeout');
    return {eval_results:[{output:1.5}]};
  };
  const rows=await evaluateRun('offline',data,verdict,{},run);
  assert.equal(calls,3);
  assert.deepEqual(rows.map(r=>r.status),['COMPLETED','UNAVAILABLE','MALFORMED_RESPONSE']);
  assert.deepEqual(rows.map(r=>r.agrees),[true,false,false]);
  assert.deepEqual(rows.map(r=>r.score),[1,undefined,undefined]);
  assert.ok(!JSON.stringify(rows).includes('unit transport timeout'));
});
