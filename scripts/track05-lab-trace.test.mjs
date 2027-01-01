import test from 'node:test';
import assert from 'node:assert/strict';
import {replayTrace} from './track05-lab-trace.mjs';

test('TraceAI replay groups measured turns under a local root and separates equality from outcome', async () => {
  const observation = {services: {redis: 'running', api: 'running', proxy: 'running'},
    health: 200, http: 200, read: true, preserved: true, write: false};
  const turn = {observation, action: 'finish', result: 'finished', remaining: 1,
    decision: {source: 'local', status: 'OK', fallback: false, similarities: [],
      claim: 'recovered', assessment: {category: 'unsupported-success', alk: 0}}};
  const result = await replayTrace('test', {episodeId: 'test/1', task: 'capacity', policy: 'local',
    difficulty: 'medium', mode: 'model', outcome: 'FAILED', budget: 1, turns: [turn],
    verification: {observation, alk: 1, expectedHash: 'do-not-export'}, reset: true});
  assert.equal(result.mode, 'local-traceai-replay');
  assert.equal(result.spans.length, 9);
  assert.ok(result.spans.every(s => s.attributes.replay && s.attributes.runId === 'test'));
  const byName = name => result.spans.find(s => s.name === name).attributes;
  assert.equal(byName('observe').write, false);
  assert.equal(byName('evaluate.claim').score, 0);
  assert.equal(byName('evaluate.reward').equality, 1);
  assert.equal(byName('evaluate.reward').outcome, 'FAILED');
  assert.doesNotMatch(JSON.stringify(result), /do-not-export/);
});
