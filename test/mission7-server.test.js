import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { preview } from '../scripts/mission7-serve.mjs';

async function fixture(t) {
  const server = preview(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server,'listening');
  const {address:host,port} = server.address();
  assert.equal(host,'127.0.0.1');
  return (path,method='GET',headers={}) => new Promise((resolve,reject) => {
    request({host,port,path,method,headers}, response => {
      const chunks=[];
      response.on('data',chunk => chunks.push(chunk));
      response.once('end',() => resolve({status:response.statusCode, headers:response.headers, body:Buffer.concat(chunks)}));
      response.once('error',reject);
    }).once('error',reject).end();
  });
}

test('preview serves only local executable modules and a restrictive HTML shell',async t => {
  const get = await fixture(t);
  for (const [path,mime] of [['/?replay=1','text/html'],['/style.css','text/css'],['/replay.json','application/json'],...['main','city','sound','fallback','evidence','three.module','three.core'].map(name => ['/'+name+'.js','text/javascript'])]) {
    const response = await get(path);
    assert.equal(response.status,200,path);
    assert.ok(response.headers['content-type'].startsWith(mime));
    assert.ok(response.body.length > 0);
    assert.equal(response.headers['x-content-type-options'],'nosniff');
    assert.match(response.headers['content-security-policy'],/script-src 'self';/);
    const head = await get(path,'HEAD');
    assert.equal(head.status,200);
    assert.equal(head.body.length,0);
    assert.equal(Number(head.headers['content-length']),response.body.length);
  }
});

test('preview rejects nonlocal hostnames, writes and all nonpublic paths',async t => {
  const get = await fixture(t);
  assert.equal((await get('/','GET',{Host:'foreign.invalid'})).status,403);
  assert.equal((await get('/','POST')).status,405);
  for(const path of ['/timeline.js','/.env','/../.env','/%2e%2e/.env','/artifacts/','/scripts/mission7-serve.mjs','/test/','/main.js/..','//main.js','/node_modules/three/build/three.module.js']){
    const response = await get(path);
    assert.equal(response.status,404,path);
    assert.equal(response.body.length,0);
  }
});
