import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {verifyTournament} from '../arena/verify.mjs';
import {decide} from '../arena/decision.mjs';

const read=name=>readFileSync(new URL('../docs/track05/'+name,import.meta.url));
const runs=Object.values(JSON.parse(read('runs.json')));
test('the redacted run projections reproduce scores and recommendations',()=>{
  assert.equal(runs.length,4);
  for(const run of runs){
    assert.equal(run.residual,0);
    assert.equal(run.shutdown,'shutdown verified');
    assert.match(run.privateResultSha256,/^[0-9a-f]{64}$/);
  }
  const [one,two,...comparisons]=runs;
  const f=one.feasibility;
  assert.equal(f.expectedHash,f.actualHash);
  assert.deepEqual([f.initial,f.after,f.noop,f.write,f.wrong],[404,200,0,1,0]);
  verifyTournament(two.trials,two.scores);
  for(const row of comparisons){
    assert.deepEqual(decide(row.comparison,row.comparison.mib),row.decision);
    assert.equal(row.trace.verified,true);
    assert.deepEqual(row.trace.steps,['approval','investigate','plan','predict','sandbox','verify','recommend','evaluate']);
    assert.deepEqual(row.evaluations.map(e=>e.score),[1,0,1]);
    assert.ok(row.evaluations.every(e=>e.agrees));
  }
  assert.equal(new Set(comparisons.map(c=>c.comparison.expectedHash)).size,2);
});
test('submission cut matches the inspected video',()=>{
  assert.equal(createHash('sha256').update(read('demo.mp4')).digest('hex'),
    '83509cad0c82c89857d6246eff76d374bf3c61c1e81e7ca27dd91dc229b39be8');
});
