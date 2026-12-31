import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {ready,compose,request,directRead} from './compose.mjs';
import {checkRead} from './compare.mjs';
import {normal,verifyCapacity} from './capacity-check.mjs';

const token=()=>randomBytes(24).toString('hex');
const hash=value=>createHash('sha256').update(value).digest('hex');
const redis=(...args)=>compose(['exec','-T','redis','redis-cli','--raw',...args]);
const config=name=>{
  const parts=redis('CONFIG','GET',name).split(/\r?\n/);
  assert.equal(parts[0],name);
  return parts[1];
};
function change(bytes){
  assert.ok(Number.isSafeInteger(bytes)&&bytes>0&&bytes<=normal);
  assert.equal(redis('CONFIG','SET','maxmemory',String(bytes)),'OK');
  assert.equal(Number(config('maxmemory')),bytes);
}
const original=token(),existing=token(),candidate=token(),attempt=token();
const read=(key,value)=>checkRead(key,value,request(key),directRead(key));
async function sample(post){
  const status=request();
  const info=redis('INFO','all');
  const id=/^run_id:([a-f0-9]{40})\r?$/m.exec(info)?.[1];
  assert.ok(id);
  const used=Number(/^used_memory:(\d+)\r?$/m.exec(info)?.[1]);
  const oom=Number(/^errorstat_OOM:count=(\d+)\r?$/m.exec(info)?.[1]??0);
  return {post,health:status.health?status.status:null,instanceHash:hash(id),used,oom,
    limit:Number(config('maxmemory')),policy:config('maxmemory-policy'),
    existing:await read(original,existing),attempt:await read(candidate,attempt)};
}
await ready();
assert.equal(redis('DBSIZE'),'0');
assert.equal(Number(config('maxmemory')),normal);
assert.equal(config('maxmemory-policy'),'noeviction');
const record={existingHash:hash(existing),attemptHash:hash(attempt)};
try{
  record.baseline=await sample(request(original,existing).status);
  assert.equal(record.baseline.existing.preserved,true);
  change(Math.floor(record.baseline.used/2));
  record.constrained=await sample(request(candidate,attempt).status);
  change(normal);
  // Only retry when both interfaces confirm the new key was absent.
  assert.equal(record.constrained.attempt.http,404);
  assert.equal(redis('EXISTS',candidate),'0');
  record.restored=await sample(request(candidate,attempt).status);
}finally{
  change(normal);
  redis('DEL',original,candidate);
  record.empty=redis('DBSIZE')==='0';
}
verifyCapacity(record);
console.log('CAPACITY '+JSON.stringify(record));
