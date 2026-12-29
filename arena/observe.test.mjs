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
