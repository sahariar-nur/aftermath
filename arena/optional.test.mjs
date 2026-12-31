import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {advise,localProviderMode,providerMode,requireKeys} from './advisor.mjs';
import {envPath} from '../scripts/project-env.mjs';

const off={llm:false,order:[],future:false};
const files=['isolated.yml','routes.yml','api/server.js','api/redis-client.js'].map(name=>
  [name,readFileSync(new URL(name,import.meta.url))]);
const recorded=Object.values(JSON.parse(readFileSync(new URL('../docs/track05/runs.json',import.meta.url))))
  .find(row=>row.comparison);

function fixture(t,contents){
  t.mock.method(fs,'readFile',async path=>{
    assert.equal(path,envPath);
    if(contents===null)throw Object.assign(Error('Missing file'),{code:'ENOENT'});
    return contents;
  });
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('Offline test')});
  const saved={};
  const options={
    id:'offline',planHash:'offline',mib:recorded.comparison.mib,files,local:true,
    save:async(name,row)=>{saved[name]=row},
    dispatch:async()=>['COMPARISON '+JSON.stringify(recorded.comparison)]
  };
  return {options,saved,fetch};
}

test('judge provider groups are independent, strict operator still requires both',()=>{
  const llm={GROQ_API_KEY:'unit'},future={FI_PROJECT_NAME:'unit',FI_API_KEY:'unit',FI_SECRET_KEY:'unit'};
  assert.deepEqual(providerMode(),off);
  assert.deepEqual(providerMode(Object.create({...llm,...future})),off);
  assert.deepEqual(providerMode({...llm,...future}),{llm:true,order:['groq'],future:true});
  assert.deepEqual(providerMode(future),{llm:false,order:[],future:true});
  for(const key of Object.keys(future))
    assert.deepEqual(providerMode({...future,...llm,[key]:'  '}),{llm:true,order:['groq'],future:false});
  assert.throws(()=>requireKeys(llm),/Missing operator/);
  assert.throws(()=>requireKeys(future),/Missing operator/);
});

test('no local file yields offline mode and a decision from recorded probes only',async t=>{
  const {options,saved,fetch}=fixture(t,null);
  assert.deepEqual(await localProviderMode(),off);
  await advise({...options,expectedProviders:off});
  assert.equal(fetch.mock.callCount(),0);
  assert.deepEqual(saved.advice.providers,off);
  assert.deepEqual(saved.advice.prediction,{prediction:'UNKNOWN',status:'OFF'});
  assert.deepEqual(saved.advice.decision,recorded.decision);
  assert.deepEqual(saved.advice.evaluations,[]);
  assert.deepEqual(saved.trace,{verified:false,steps:[],traceId:null,status:'OFF'});
});

test('provider changes since approval prevent dispatch',async t=>{
  const {options,saved,fetch}=fixture(t,'GROQ_API_KEY=unit\nFI_PROJECT_NAME=unit');
  const dispatch=t.mock.fn();
  await assert.rejects(advise({...options,dispatch,expectedProviders:off}),/Provider selection changed/);
  assert.equal(dispatch.mock.callCount(),0);
  assert.equal(fetch.mock.callCount(),0);
  assert.deepEqual(saved,{});
});

test('incomplete comparison stays unknown when hosted providers are off',async t=>{
  const {options,saved,fetch}=fixture(t,'FI_PROJECT_NAME=unit\nGROQ_API_KEY="  "');
  await assert.rejects(advise({...options,dispatch:async()=>['COMPARISON {}']}),/Incomplete agent evidence/);
  assert.equal(saved.advice.decision.verdict,'UNKNOWN');
  assert.equal(saved.advice.decision.apply,false);
  assert.equal(saved.trace.status,'OFF');
  assert.equal(fetch.mock.callCount(),0);
});

test('an opted-in provider outage cannot silently downgrade to keyless success',async t=>{
  const {options,saved,fetch}=fixture(t,'GROQ_API_KEY=unit');
  await assert.rejects(advise(options),/Incomplete agent evidence/);
  assert.equal(fetch.mock.callCount(),1);
  assert.deepEqual(saved.advice.providers,{llm:true,order:['groq'],future:false});
  assert.equal(saved.advice.prediction.prediction,'UNKNOWN');
  assert.equal(saved.advice.prediction.status,'UNAVAILABLE');
  assert.equal(saved.advice.prediction.provider,undefined);
  assert.equal(saved.trace.status,'OFF');
});

test('approval binds provider order even when both modes have a model',async t=>{
  const {options,fetch}=fixture(t,'NVIDIA_API_KEY=unit');
  const dispatch=t.mock.fn();
  await assert.rejects(advise({...options,dispatch,expectedProviders:providerMode({GROQ_API_KEY:'unit'})}),
    /Provider selection changed/);
  assert.equal(dispatch.mock.callCount(),0);
  assert.equal(fetch.mock.callCount(),0);
});

test('approval binds the hosted project before any network call',async t=>{
  const {options,fetch}=fixture(t,'FI_PROJECT_NAME=one\nFI_API_KEY=unit\nFI_SECRET_KEY=unit');
  const {localProviderPlan}=await import('./advisor.mjs');
  const plan=await localProviderPlan();
  fs.readFile.mock.mockImplementation(async()=> 'FI_PROJECT_NAME=two\nFI_API_KEY=unit\nFI_SECRET_KEY=unit');
  await assert.rejects(advise({...options,expectedProviders:plan.providers,expectedProject:plan.projectSelector}),
    /project changed/);
  assert.equal(fetch.mock.callCount(),0);
});

test('NVIDIA alone can forecast and an explicit UNKNOWN is a valid abstention',async t=>{
  const {options,saved,fetch}=fixture(t,'NVIDIA_API_KEY="unit" # optional\nGROQ_API_KEY= ');
  const {models}=await import('../dist/providers.js');
  fetch.mock.mockImplementation(async()=>Response.json({model:models.nvidia,
    choices:[{finish_reason:'stop',message:{content:'UNKNOWN'}}]}));
  await advise(options);
  assert.equal(fetch.mock.callCount(),1);
  assert.equal(saved.prediction.prediction.status,'RECEIVED');
  assert.equal(saved.prediction.prediction.provider,'nvidia');
  assert.equal(saved.prediction.prediction.model,models.nvidia);
  assert.equal(saved.prediction.prediction.prediction,'UNKNOWN');
  assert.deepEqual(saved.advice.decision,recorded.decision);
});

test('invalid forecasts never become evidence of a reply',async t=>{
  const {options,saved,fetch}=fixture(t,'GROQ_API_KEY=unit\nNVIDIA_API_KEY=unit');
  fetch.mock.mockImplementation(async(_,init)=>Response.json({model:JSON.parse(init.body).model,
    choices:[{finish_reason:'stop',message:{content:'SAFE but UNSAFE'}}]}));
  await assert.rejects(advise(options),/Incomplete agent evidence/);
  const {prediction}=saved.advice;
  assert.deepEqual(prediction.attempts.map(a=>a.status),['INVALID_RESPONSE','INVALID_RESPONSE']);
  assert.equal(prediction.prediction,'UNKNOWN');
  assert.equal(prediction.provider,undefined);
  assert.equal(prediction.model,undefined);
});
