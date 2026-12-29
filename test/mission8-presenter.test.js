import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { preview } from '../scripts/mission7-serve.mjs';
import { checkedInvestigation } from '../web/evidence.js';
import { atStep, durations, duration, pauses, scene, narrative, verdict } from '../web/story.js';

const read=async name=>JSON.parse(await readFile(new URL('../web/'+name+'.json',import.meta.url)));
const investigation=await read('investigation');
const {runs}=await read('replay');

test('presenter refuses modified forecasts, hosted scores and reordered steps',async()=>{
  assert.equal(await checkedInvestigation(investigation),investigation);
  for(const change of [r=>r.model.status='CONFIRMED',r=>r.evaluations[1].score=1,
    r=>r.trace.spans.reverse(),r=>r.phases[2].after=503]){
    const altered=structuredClone(investigation);
    change(altered);
    await assert.rejects(checkedInvestigation(altered),/integrity/);
  }
});

test('the replay recommendation requires observed failure and an empty restart',()=>{
  for(const run of runs)assert.equal(verdict(run),'Block');
  for(const patch of [{baseline:null},{outage:200},{outageError:undefined},{outageHealth:503},{emptyAfterRestart:200}]){
    assert.equal(verdict({...runs[0],...patch}),'Review');
  }
  const cues=narrative(runs[0],investigation);
  assert.match(cues[5][1],/^Block/);
  assert.equal(cues[9][4],investigation.phases[1]);
  assert.equal(cues[9][5],investigation.phases[2]);
  assert.equal(cues.length,durations.length);
});

test('the two reveals have operator holds and a 75-second film cadence with reversed displacement',()=>{
  assert.equal(duration,75000);
  assert.deepEqual(pauses.map(atStep),[31000,51000]);
  assert.equal(atStep(9),67000);
  for(let n=0;n<=60;n++){
    assert.ok(Math.abs(scene(3,n/60)[0]-scene(6,1-n/60)[0])<1e-9);
    assert.equal(scene(6,n/60)[2],true);
  }
  assert.equal(scene(7,1)[1],0);
  assert.equal(scene(8,1)[1],1);
});

test('offline entry redirects only the root and serves the pinned font and checked projection',async t=>{
  const server=preview(0,true);
  t.after(()=>server.close());
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const page=await fetch(base);
  assert.equal(page.url,base+'/?present=1');
  assert.equal(page.status,200);
  assert.match(page.headers.get('content-security-policy'),/font-src 'self'/);
  assert.match(await page.text(),/Start presentation/);
  const font=await fetch(base+'/space-grotesk.woff2');
  assert.match(font.headers.get('content-type'),/^font\/woff2/);
  assert.equal(createHash('sha256').update(new Uint8Array(await font.arrayBuffer())).digest('hex'),
    'c30bc6cc905be1746eb304524379c51ce0469e18e65ff848a4ed0826b8bfc88e');
  assert.deepEqual(await checkedInvestigation(await (await fetch(base+'/investigation.json')).json()),investigation);
  assert.equal((await fetch(base+'/story.js')).status,200);
});
