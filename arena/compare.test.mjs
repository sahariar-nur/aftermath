import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {compare,checkRead} from './compare.mjs';

test('runtime targets reject strings, fractional and out-of-range values before Compose',async()=>{
  for(const target of [undefined,'24',16,17.1,33,null,NaN,Infinity]){
    await assert.rejects(compare(target),/Invalid memory target/);
  }
});
test('preservation needs a matching HTTP key, ALK result, status and independent store',async()=>{
  const key=randomBytes(24).toString('hex'),value=randomBytes(24).toString('hex');
  const reply={status:200,key,value};
  const success=await checkRead(key,value,reply,value);
  assert.equal(success.preserved,true);
  assert.equal(success.alk,1);
  assert.match(success.directHash,/^[a-f0-9]{64}$/);
  assert.equal(success.directHash,success.observedHash);
  assert.ok(!JSON.stringify(success).includes(key) && !JSON.stringify(success).includes(value));
  for(const [change,direct] of [[{key:'other'},value],[{status:null},value],
    [{value:'other'},value],[{},'other'],[{},'']]){
    assert.equal((await checkRead(key,value,{...reply,...change},direct)).preserved,false);
  }
  assert.deepEqual(await checkRead(key,value,{status:404},''),
    {http:404,observedHash:null,directHash:null,preserved:false,alk:0});
});
