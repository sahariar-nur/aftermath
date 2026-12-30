import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {advise,localProviderMode,providerMode,requireKeys} from './advisor.mjs';
import {envPath} from '../scripts/project-env.mjs';

const off={llm:false,future:false};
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
  assert.deepEqual(providerMode({...llm,...future}),{llm:true,future:true});
  assert.deepEqual(providerMode(future),{llm:false,future:true});
  for(const key of Object.keys(future))
    assert.deepEqual(providerMode({...future,...llm,[key]:'  '}),{llm:true,future:false});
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
  assert.deepEqual(saved.advice.providers,{llm:true,future:false});
  assert.deepEqual(saved.advice.prediction,{prediction:'UNKNOWN',status:'UNAVAILABLE'});
  assert.equal(saved.trace.status,'OFF');
});
