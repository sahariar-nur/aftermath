import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

// Mission 006 retained the two MIT source files at this revision. The checked-in
// server omits trailing spaces. Restore just those spaces in the build payload
// and require the original content digest before any approval can be issued.
const digest=b=>createHash('sha256').update(b).digest('hex');
export function upstream(files){
  const input=new Map(files);
  const lines=input.get('api/server.js').toString().split('\n');
  for(const n of [19,22,23,34,35,36,56,57,58,65,66,75,76,90])lines[n-1]+=n===19?'  ':' ';
  const server=Buffer.from(lines.join('\n'));
  const identity={
    project:'ArtemRivnyi/docker-multi-container-demo',
    revision:'58527d51b06e089e398b3a131b097d66f864f9af',
    server:digest(server),client:digest(input.get('api/redis-client.js')),
    license:digest(input.get('api/LICENSE')),deployment:'AFTERMATH isolated Compose'
  };
  assert.equal(identity.server,'3413aca8041f1f3e22969ee1547a742492173fc43839f97067af7f8294acedf0');
  assert.equal(identity.client,'52f5c75ac8076aa5dbed016452c10e63a10eca765e9502bfb844f18e7af97173');
  assert.equal(identity.license,'6a9ec1cddca975722e686819a62376cd2fc3fa0f1edd75467b000f620a3eaaca');
  return {identity,server};
}
