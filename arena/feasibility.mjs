import assert from 'node:assert/strict';
import { randomBytes,createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { grade } from './reward.mjs';
import { compose,request,directRead,ready } from './compose.mjs';

const version=JSON.parse(readFileSync('node_modules/@future-agi/agent-learning-kit/package.json')).version;
assert.equal(version,'0.4.1');
const key=randomBytes(12).toString('hex'), expected=randomBytes(24).toString('hex');
await ready();
const before=request(key);
assert.equal(before.status,404);
const pending=await grade(before.value,expected);
assert.equal(pending.score,0);
assert.equal(request(key,expected).status,200);
const observed=request(key);
assert.equal(observed.status,200);
assert.equal(observed.key,key);
const stored=directRead(key);
assert.equal(stored,observed.value);
const success=await grade(observed.value,expected);
const mismatch=await grade(observed.value,randomBytes(24).toString('hex'));
assert.deepEqual([success.score,mismatch.score],[1,0]);
const services=compose(['ps','--status','running','--services']).split('\n').sort();
assert.deepEqual(services,['api','proxy','redis']);
const digest=s=>createHash('sha256').update(s).digest('hex');
console.log('RESULT '+JSON.stringify({version,engine:success.engine,metric:success.metric,services,
  initial:before.status,after:observed.status,expectedHash:digest(expected),actualHash:digest(stored),
  noop:pending.score,write:success.score,wrong:mismatch.score}));
