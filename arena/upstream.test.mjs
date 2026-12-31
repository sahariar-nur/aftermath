import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {upstream} from './upstream.mjs';

test('restore retained MIT source from tracked bytes, reject drift',()=>{
  const files=['api/server.js','api/redis-client.js','api/LICENSE'].map(n=>[n,readFileSync(new URL(n,import.meta.url))]);
  const {identity,server}=upstream(files);
  assert.equal(identity.revision,'58527d51b06e089e398b3a131b097d66f864f9af');
  assert.equal(server.toString().replace(/ +$/gm,''),files[0][1].toString());
  for(const [name] of files)assert.throws(()=>upstream([...files,[name,Buffer.from('drift')]]));
});
