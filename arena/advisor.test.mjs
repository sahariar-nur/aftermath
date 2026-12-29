import assert from 'node:assert/strict';
import test from 'node:test';
import {forecastToken,evaluateRun} from './advisor.mjs';

test('only a complete, single model label is usable',()=>{
  const reply=(content,finish_reason='stop')=>({choices:[{finish_reason,message:{content}}]});
  for(const s of ['SAFE','UNSAFE','UNKNOWN'])assert.equal(forecastToken(reply(s)),s);
  for(const raw of [null,reply('SAFE','length'),reply('UNSAFE or SAFE'),reply('OK')])
    assert.equal(forecastToken(raw),'UNKNOWN');
});
test('groundedness failures cannot promote an unsupported claim',async()=>{
  const data={mib:23,proposed:{health:200,http:404}};
  const verified={verdict:'BLOCK',alternative:'IN_PLACE',successfulSamples:4};
  const unavailable=async()=>{throw Error('offline')};
  assert.deepEqual(await evaluateRun('unit',data,{}, {},unavailable),[]);
  const rows=await evaluateRun('unit',data,verified,{},unavailable);
  assert.equal(rows.length,3);
  assert.ok(rows.every(r=>r.status==='UNAVAILABLE'&&!r.agrees));
  const allPositive=await evaluateRun('unit',data,verified,{},async()=>({eval_results:[{output:1}]}));
  assert.deepEqual(allPositive.map(r=>r.agrees),[true,false,true]);
});
