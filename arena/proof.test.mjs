import assert from 'node:assert/strict';
import test from 'node:test';
import {prove,evidence} from './proof.mjs';

test('real records replay the failed policy, repaired route and ALK configuration mistake',async()=>{
  const result=await prove(evidence());
  assert.equal(result.before.alk,0);
  assert.equal(result.after.alk,1);
  assert.equal(result.sameDigestCheck[0].reason,'METRIC_CONFIG_INVALID');
  assert.equal(result.sameDigestCheck[1].reason,'EQUAL');
});
test('different policy, unrelated failure, missing evidence and altered reads are refused',async()=>{
  for(const change of [
    e=>e.policy=Buffer.from('different'),
    e=>e.rescue.strategy.memory.episode=1,
    e=>e.rescue.strategy.memory.unresolved=[],
    e=>e.rescue.record.checks.at(-1).observedHash=null,
    e=>e.rescue.record.plans[1].source='observed state',
    e=>e.capacity.record.constrained.oom=0,
    e=>e.rescue.shutdown=null
  ]){
    const data=evidence();
    change(data);
    await assert.rejects(prove(data));
  }
});
