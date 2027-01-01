import assert from 'node:assert/strict';
import test from 'node:test';
import {corpus, freezeMemory, retrieve} from './experience.mjs';
import {design, verifyStudy} from './experiment.mjs';

// Independent local consistency fixture. This is not part of the saved corpus.
function history(selector = 'api') {
  const study = design({selector, agent: 'noop'});
  const [task] = study.tasks;
  const observation = {services: {api: 'exited', redis: 'running', proxy: 'running'},
    health: null, http: null, read: null, write: null, preserved: true};
  const expectedHash = 'a'.repeat(64);
  const row = {
    task, version: 2, policy: 'noop', programHash: study.hashes.noop, valid: true, reset: true,
    turns: [{observation, remaining: task.budget, action: 'finish', result: 'finished'}],
    stop: 'finished', score: 0, after: observation,
    final: {observation, expectedHash, directHash: expectedHash, observedHash: null, alk: 0,
      writeProof: null, instanceHash: 'b'.repeat(64), injection: null}
  };
  const totals = verifyStudy(study, [row]);
  const identity = {id: '00000000-0000-0000-0000-000000000000', commit: 'c'.repeat(40),
    planHash: 'sha256:' + 'd'.repeat(64)};
  const report = {...identity, cleanup: true, study, episodes: [row], totals};
  const result = {...identity, exitCode: 0, lines: ['WORKER_CHECKS_PASSED', 'TURN_RECORD ' + JSON.stringify(row),
    'TURN_TOTALS ' + JSON.stringify(totals), 'RESIDUAL 0', 'COMPLETE']};
  return [report, result, {...identity, manifest: {study}}];
}

test('memory export verifies rows and cleanup, strips metadata and never updates the evaluation corpus', () => {
  const args = history();
  const next = freezeMemory(...args);
  assert.deepEqual(next, freezeMemory(...history()));
  assert.notEqual(next.version, corpus.version);
  const episode = next.episodes[0];
  assert.equal(episode.success, false);
  assert.deepEqual(Object.keys(episode.turns[0]).sort(), ['action', 'observation', 'result']);
  args[0].episodes[0].turns[0].observation.services.api = 'running';
  assert.equal(episode.turns[0].observation.services.api, 'exited');
  assert.throws(() => { episode.after.services.api = 'running'; }, TypeError);
  for (const change of [
    ([report]) => report.cleanup = false,
    ([report]) => report.episodes[0].reset = false,
    ([, result]) => result.lines.splice(-2, 1),
    ([, , plan]) => plan.commit = '0'.repeat(40),
    ([report, result]) => {
      report.episodes[0].score = 1;
      result.lines[1] = 'TURN_RECORD ' + JSON.stringify(report.episodes[0]);
    }
  ]) {
    const evidence = history();
    change(evidence);
    assert.throws(() => freezeMemory(...evidence));
  }
  assert.throws(() => freezeMemory(...history('judge:api:2')), /Reserved/);
});

test('frozen development and demo memory retains distinct trajectories and incomplete recovery', () => {
  assert.match(corpus.version, /^[a-f0-9]{64}$/);
  assert.deepEqual(corpus.source.splits, ['development', 'demo']);
  assert.throws(() => corpus.episodes.pop(), TypeError);
  const orders = corpus.episodes.filter(e => e.success && e.turns.length === 3);
  assert.equal(new Set(orders.map(e => e.turns.map(t => t.action).join(','))).size, 3);
  assert.ok(corpus.episodes.some(e => !e.success && e.turns.length > 1 && e.after.write === false));
});

test('retrieval uses only public symptoms and preserves the distinction between a move and final success', () => {
  const symptom = {services: {api: 'running', proxy: 'running', redis: 'running'},
    health: 200, http: 200, preserved: true, read: true, write: false};
  const matches = retrieve(symptom);
  assert.deepEqual(matches.map(m => [m.action, m.success, m.similarity]),
    [['restore-capacity', true, 1], ['finish', false, 1]]);
  assert.equal(matches[0].after.write, true);
  assert.equal(matches[1].after.write, false);
  assert.deepEqual(matches, retrieve({...symptom, id: 'unknown', score: 1, private: 'ignored'}));
  assert.throws(() => { matches[0].after.write = false; }, TypeError);
  assert.deepEqual(retrieve({...symptom, write: true}), []);
  const combined = retrieve({...symptom, read: false, preserved: false, http: 404});
  assert.deepEqual(new Set(combined.map(m => m.action)), new Set(['restore-value', 'restore-capacity']));
  assert.ok(combined.every(m => m.similarity === 0.5));
  for (const item of combined) {
    assert.deepEqual(Object.keys(item).sort(), ['action', 'after', 'observation', 'result', 'similarity', 'success']);
  }
});
