import test from 'node:test';
import assert from 'node:assert/strict';
import {Episode,task,validate,levels,agents} from './environment.mjs';
import {policy} from './policies.mjs';
import {verifyTournament} from './verify.mjs';

test('only unique ordered repairs for observed faults can be executed',async()=>{
  for(let mask=1;mask<=7;mask++){
    const services={redis:mask&1?'paused':'running',api:mask&2?'exited':'running',proxy:mask&4?'exited':'running'};
    const {plan}=policy('good',{services});
    assert.deepEqual(validate({plan},services),plan);
    for(const kind of agents.slice(2))assert.equal(validate(policy(kind,{services}),services),null);
    for(const message of [null,{}, {plan,score:1},{plan:plan[0]},{plan:[null]},
      {plan:[...plan,plan[0]]},{plan:['start-proxy','start-api']}])assert.equal(validate(message,services),null);
    assert.equal(validate({plan},{redis:'running',api:'running',proxy:'running'}),null);
  }
  const closed=new Episode();
  assert.throws(()=>closed.plan({plan:[]}));
  assert.throws(()=>closed.step());
  await assert.rejects(closed.score());
});
test('faults sampled without replacement and unsupported tasks refused',()=>{
  for(const [i,level] of levels.entries()){
    const result=task(level);
    assert.equal(new Set(result).size,i+1);
    assert.equal(result.length,i+1);
  }
  assert.throws(()=>task('other'));
});
test('tournament rejects incomplete, duplicated or unverified evidence',()=>{
  assert.throws(()=>verifyTournament([],{}));
  assert.throws(()=>verifyTournament(Array(18).fill({expectedHash:'0'.repeat(64)}),{}));
});
