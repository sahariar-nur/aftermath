import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {review} from './track05-review.mjs';
import {decide} from '../arena/decision.mjs';
import {verifyRecovery} from '../arena/rescue.mjs';

const saved=file=>readFileSync(new URL('../docs/track05/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n');
test('the offline receipt reflects the redacted hosted trace, local checks and comparison',()=>{
  const html=review().trimEnd();
  assert.equal(html,saved('review.html').trimEnd());
  assert.doesNotMatch(html,/<script|https?:|<iframe|nvidia/i);
  const run=JSON.parse(saved('browser-29.json'));
  assert.deepEqual(decide(run.comparison,run.comparison.mib),run.decision);
  assert.equal(run.cleanup,'RESIDUAL 0');
  assert.equal(run.shutdown,'shutdown verified');
  assert.equal(run.provider,'groq');
  assert.deepEqual(run.evaluations.map(e=>e.score),[1,0,1]);
  assert.ok(run.evaluations.every(e=>e.agrees&&e.status==='COMPLETED'));
  assert.deepEqual(run.trace.steps,['approval','investigate','plan','predict','sandbox','verify','recommend','evaluate']);
  const spans=JSON.parse(saved('trace-29.json')).spans;
  for(const span of spans)assert.ok(html.includes(span.spanId));
});

test('browser recovery used the local plan and matched both reads after an invalid model response',()=>{
  const trial=JSON.parse(saved('browser-recovery.json'));
  assert.equal(trial.proposal.status,'UNAVAILABLE');
  assert.equal(trial.proposal.attempts.at(-1).status,'INVALID_RESPONSE');
  assert.equal(trial.proposal.first,null);
  assert.equal(trial.record.plans[0].source,'failed episode');
  assert.equal(verifyRecovery(trial.record,{...trial.strategy,first:null}),'RECOVERED');
  assert.equal(trial.verdict,'RECOVERED');
  assert.equal(trial.cleanup,'RESIDUAL 0');
  assert.equal(trial.shutdown,'shutdown verified');
  const final=trial.record.checks.at(-1);
  assert.equal(final.keyMatched,true);
  assert.equal(final.directHash,final.observedHash);
  assert.equal(final.directHash,final.expectedHash);
});
