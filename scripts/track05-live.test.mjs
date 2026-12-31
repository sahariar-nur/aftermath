import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {liveServer} from './track05-live.mjs';

test('loopback only exposes the live screen and rejects unsupported requests before approval',async t=>{
  const server=liveServer(0);
  t.after(()=>server.close());
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const get=path=>fetch(origin+path);
  const post=(path,data,source=origin)=>fetch(origin+path,{method:'POST',headers:{origin:source,
    'Content-Type':'application/json'},body:JSON.stringify(data)});
  const idle=await (await get('/state')).json();
  assert.equal(idle.phase,'idle');
  assert.deepEqual(idle.nodes.map(n=>n.id),['proxy','api','redis']);
  assert.deepEqual(idle.edges,[{from:'proxy',to:'api'},{from:'api',to:'redis'}]);
  assert.equal((await get('/')).status,200);
  assert.equal((await get('/replay.json')).status,404);
  for(const mib of [null,16,33,17.1,'20',[],{}])assert.equal((await post('/run',{mib})).status,400);
  for(const faults of [null,[],{},'',17,'api,api','api,redis','all','redis,','proxy,extra'])
    assert.equal((await post('/run',{faults})).status,400);
  assert.equal((await post('/run',{faults:'api',mib:24})).status,400);
  assert.equal((await post('/run',{mib:23,apply:true})).status,400);
  assert.equal((await post('/run',{mib:23},'null')).status,403);
  assert.equal((await post('/reset',{})).status,409);
  assert.deepEqual(await (await get('/state')).json(),idle);
});
