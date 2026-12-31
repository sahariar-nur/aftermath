import test from 'node:test';
import {createHash} from 'node:crypto';
import {verifyMatrix} from '../arena/verify.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {capturePolicy} from '../arena/capture.mjs';

test('policy intake snapshots a bounded source file without executing it',async()=>{
  const path='examples/two-moves.cjs';
  assert.deepEqual(await capturePolicy(path),await readFile(path));
  for(const invalid of ['.env','../file.cjs','examples/../sample.cjs','/tmp/demo.cjs','src/demo.cjs',
    'bad name.cjs','foo.js','foo.cjs\n','bad;file.cjs','a'.repeat(65)+'.cjs']){
    await assert.rejects(capturePolicy(invalid),/Use a .cjs file/);
  }
});

test('recorded seven-case tournament matches the submitted policy and recomputed scores',async()=>{
  const record=JSON.parse(await readFile('docs/track05/tournament-49.json','utf8'));
  const digest=createHash('sha256').update(await capturePolicy('examples/two-moves.cjs')).digest('hex');
  assert.equal(record.judgeHash,digest);
  assert.deepEqual([record.workerChecks,record.cleanup,record.shutdown],[true,'RESIDUAL 0','shutdown verified']);
  assert.match(record.resultSha256,/^[a-f0-9]{64}$/);
  verifyMatrix(record.episodes,record.scores,digest);
  assert.equal(record.scores.judge,6);
  const hard=record.episodes.at(-1);
  assert.deepEqual(hard.executed,['resume-redis','start-api']);
  assert.equal(hard.states.proxy,'exited');
  assert.equal(hard.policyStatus,'OK');
});
