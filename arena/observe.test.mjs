import test from 'node:test';
import assert from 'node:assert/strict';
import {startTrace,verifiedReceipt} from './observe.mjs';

const trace='00000000-0000-0000-0000-000000000001',project='unit-project',id='unit-run';
const rootId='1'.repeat(16),children=[{name:'plan',spanId:'2'.repeat(16)},{name:'verify',spanId:'3'.repeat(16)}];
const expected={id,project,traceId:trace.replaceAll('-',''),rootId,children};
const make=()=>({result:{trace:{id:trace,project},observation_spans:children.map(({name,spanId})=>({
  observation_span:{name,id:spanId,project,trace,parent_span_id:rootId,span_attributes:{run_id:id}},children:[]
}))}});

test('trace receipt binds each step to its project, run, parent, trace and issued span ID',()=>{
  const body=make();
  assert.equal(verifiedReceipt(body,expected),true);
  body.result.observation_spans=[{observation_span:{id:rootId},children:body.result.observation_spans}];
  assert.equal(verifiedReceipt(body,expected),true);
  for(const field of ['id','name','project','trace','parent_span_id','span_attributes']){
    const changed=make();
    changed.result.observation_spans[0].observation_span[field]='other';
    assert.equal(verifiedReceipt(changed,expected),false);
  }
});

test('empty, incomplete, duplicated and failed receipts cannot attest a run',async()=>{
  const body=make();
  for(const result of [null,{}, {...body,status:false}])assert.equal(verifiedReceipt(result,expected),false);
  body.result.observation_spans.pop();
  assert.equal(verifiedReceipt(body,expected),false);
  body.result.observation_spans.push(body.result.observation_spans[0]);
  assert.equal(verifiedReceipt(body,expected),false);
  await assert.rejects(startTrace({id:'0'.repeat(36),env:{}}),/configuration missing/);
});

test('a retrieved prediction must identify the provider and model that answered',()=>{
  const forecast={forecast_provider:'nvidia',forecast_model:'unit-model',forecast_status:'RECEIVED'};
  const receipt=make();
  const attrs=receipt.result.observation_spans[0].observation_span.span_attributes;
  const request={...expected,children:[{...children[0],forecast},children[1]]};
  assert.equal(verifiedReceipt(receipt,request),false);
  Object.assign(attrs,forecast);
  assert.equal(verifiedReceipt(receipt,request),true);
  attrs.forecast_model='other';
  assert.equal(verifiedReceipt(receipt,request),false);
});

test('Future AGI lookup checks project identity and classifies HTTP failures without a model key',async t=>{
  const {checkProject}=await import('./observe.mjs');
  const env={FI_PROJECT_NAME:'test name',FI_API_KEY:'dummy',FI_SECRET_KEY:'dummy'};
  const request=t.mock.method(globalThis,'fetch',async()=>Response.json({result:{projects:[{name:'test name',id:'1'}]}}));
  assert.equal((await checkProject({})).status,'MISSING_CONFIGURATION');
  assert.equal(request.mock.callCount(),0);
  assert.deepEqual(await checkProject(env),{project:'1',status:'VERIFIED'});
  const [url,config]=request.mock.calls[0].arguments;
  assert.equal(url,'https://api.futureagi.com/tracer/project/?name=test%20name');
  assert.equal(config.redirect,'error');
  assert.equal((await checkProject({...env,FI_PROJECT_ID:'2'})).status,'PROJECT_MISMATCH');
  for(const status of [401,403,404,429]){
    request.mock.mockImplementation(async()=>new Response('private',{status}));
    assert.deepEqual(await checkProject(env),{status:'HTTP_'+status});
  }
  request.mock.mockImplementation(async()=>{throw new DOMException('private','TimeoutError')});
  assert.deepEqual(await checkProject(env),{status:'TIMEOUT'});
});
