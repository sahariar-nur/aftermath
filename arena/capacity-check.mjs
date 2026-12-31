import assert from 'node:assert/strict';
const hash=/^[a-f0-9]{64}$/;
export const normal=16*2**20;
export function verifyCapacity(record){
  const {existingHash,attemptHash,baseline,constrained,restored,empty}=record;
  assert.match(existingHash,hash);
  assert.match(attemptHash,hash);
  assert.notEqual(existingHash,attemptHash);
  assert.equal(empty,true);
  for(const row of [baseline,constrained,restored]){
    assert.match(row.instanceHash,hash);
    assert.equal(row.instanceHash,baseline.instanceHash);
    assert.equal(row.policy,'noeviction');
    assert.ok(Number.isSafeInteger(row.oom)&&row.oom>=0);
    assert.ok(Number.isSafeInteger(row.used)&&row.used>0);
    assert.equal(row.health,200);
    assert.deepEqual(row.existing,{http:200,observedHash:existingHash,directHash:existingHash,preserved:true,alk:1});
  }
  assert.equal(baseline.limit,normal);
  assert.equal(restored.limit,normal);
  assert.equal(constrained.limit,Math.floor(baseline.used/2));
  assert.ok(constrained.limit>=1&&constrained.limit<normal&&constrained.used>constrained.limit);
  assert.equal(baseline.post,200);
  assert.equal(constrained.post,500);
  assert.equal(restored.post,200);
  assert.equal(constrained.oom,baseline.oom+1);
  assert.equal(restored.oom,constrained.oom);
  for(const row of [baseline,constrained])
    assert.deepEqual(row.attempt,{http:404,observedHash:null,directHash:null,preserved:false,alk:0});
  assert.deepEqual(restored.attempt,{http:200,observedHash:attemptHash,directHash:attemptHash,preserved:true,alk:1});
  return 'WRITE_REJECTED_THEN_RECOVERED';
}
