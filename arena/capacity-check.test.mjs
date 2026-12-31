import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyCapacity,normal} from './capacity-check.mjs';

function fixture(){
  const existingHash='1'.repeat(64),attemptHash='2'.repeat(64);
  const ok=hash=>({http:200,directHash:hash,observedHash:hash,alk:1,preserved:true});
  const row=()=>({instanceHash:'3'.repeat(64),health:200,post:200,oom:0,used:1000000,
    limit:normal,policy:'noeviction',existing:ok(existingHash),
    attempt:{http:404,directHash:null,observedHash:null,alk:0,preserved:false}});
  return {existingHash,attemptHash,empty:true,baseline:row(),
    constrained:{...row(),post:500,oom:1,limit:500000},restored:{...row(),oom:1,attempt:ok(attemptHash)}};
}
test('requires same process, measured OOM, successful retry and both payloads',()=>{
  assert.equal(verifyCapacity(fixture()),'WRITE_REJECTED_THEN_RECOVERED');
  for(const change of [
    x=>x.empty=false,x=>x.constrained.post=200,x=>x.constrained.oom=0,x=>x.constrained.limit=1,
    x=>x.constrained.attempt.directHash=x.attemptHash,x=>x.constrained.policy='allkeys-lru',
    x=>x.constrained.health=null,x=>x.constrained.existing.alk=0,x=>x.baseline.attempt.http=200,
    x=>x.restored.limit=0,x=>x.restored.instanceHash='9'.repeat(64),x=>x.restored.attempt.alk=0,
    x=>x.restored.attempt.observedHash=x.existingHash,x=>x.restored.existing.directHash=null
  ]){
    const row=fixture();
    change(row);
    assert.throws(()=>verifyCapacity(row));
  }
});
