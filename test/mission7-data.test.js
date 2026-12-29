import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { graph, projectRun } from '../scripts/mission7-export.mjs';
import { checkedReplay } from '../web/evidence.js';

const sha = data => createHash('sha256').update(data).digest('hex');
const replay = JSON.parse(await readFile(new URL('../web/replay.json', import.meta.url),'utf8'));

test('browser accepts the reviewed recording and refuses altered timings', async () => {
  assert.equal(await checkedReplay(replay),replay);
  const changed = structuredClone(replay);
  changed.runs[0].outageMs++;
  await assert.rejects(checkedReplay(changed),/Replay integrity check failed/);
});

test('the clean-clone projection is the exact reviewed replay of three distinct runs', async () => {
  // No private captures are distributed. Pin the sanitized projection independently of line endings.
  assert.equal(sha(JSON.stringify(replay)), '526f71e3cc52d3ee1fd216dc379df114856b1887fe7977cdd41a215a17580286');
  assert.equal(replay.kind,'replay');
  assert.equal(new Set(replay.runs.map(run=>run.id)).size,3);
  assert.deepEqual(replay.runs.map(run=>[run.baselineMs,run.outageMs,run.recoveryMs]),
    [[5,3503,5],[81,3503,4],[4,3502,75]]);
  const review = await readFile(new URL('../docs/MISSION-006-DEMOS.md', import.meta.url),'utf8');
  for (const run of replay.runs) {
    assert.ok(review.split('\n').some(line=>line.includes(run.id+'.log') && line.includes(run.hash)));
    assert.deepEqual([run.baseline,run.outage,run.recovery,run.outageHealth],[200,null,200,200]);
    assert.deepEqual([run.emptyBeforeWrite,run.emptyAfterRestart,run.residualResources],[404,404,0]);
  }
});

test('service graph follows the pinned proxy route and Compose dependency', async () => {
  const runner = await readFile(new URL('../scripts/mission6-demo.sh', import.meta.url));
  assert.deepEqual(graph(runner),{nodes:replay.nodes,edges:replay.edges});
  assert.deepEqual(replay.edges.map(e=>[e.from,e.to]),[['proxy','api'],['api','redis']]);
  assert.throws(()=>graph(Buffer.from(String(runner).replace('http://api:3000','http://other:3000'))),/runner differs/);
});

test('a changed log fails verification before any response data is parsed', () => {
  const run=replay.runs[0];
  assert.throws(()=>projectRun(Buffer.from('corrupt'),run.id,run.hash,1),/hash mismatch/);
});
