import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

const practice = (...args) => spawnSync(process.execPath, ['arena/practice.mjs', ...args], {
  encoding: 'utf8', env: {PATH: '', SystemRoot: process.env.SystemRoot}, timeout: 30000
});

test('practice labels every export as simulated and links claim checks to local replay spans', () => {
  const cli = practice('api-capacity', '--trials', '2', '--trace');
  assert.equal(cli.status, 0, cli.stderr);
  const result = JSON.parse(cli.stdout);
  assert.equal(result.mode, 'simulation');
  assert.equal(result.timelines.length, 8);
  assert.equal(result.traces.length, 8);
  assert.equal(result.paired.local.pairs, 2);
  assert.equal(result.paired.local.deltaWins, result.totals['local-memory'].wins - result.totals.local.wins);
  assert.equal(result.totals.local.retrievals, 0);
  assert.ok(result.totals['local-memory'].retrievals > 0);
  for (const [i, trace] of result.traces.entries()) {
    assert.ok(trace.spans.every(s => s.attributes.episodeId === result.timelines[i].episodeId));
    assert.equal(trace.mode, 'local-traceai-replay');
  }
});

test('practice refuses hosted inference and user-supplied code', () => {
  for (const args of [['--agents','groq'], ['--policy','judge-policy.cjs']]) {
    const result = practice('api', ...args);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /only bundled offline policies/);
  }
});

test('explorer matches fresh six-policy decisions and independent recorded receipts', () => {
  const cli = practice('sample,held-out,judge:api+proxy+missing:3', '--agents',
    'good,baseline,local,local-memory,local-prereq-v1,local-prereq-v1-memory', '--trials', '2');
  assert.equal(cli.status, 0, cli.stderr);
  const panel = JSON.parse(cli.stdout);
  assert.equal(panel.timelines.length, 60);
  const check = () => spawnSync(process.execPath, ['docs/track05/build-replay.cjs', '--check'], {
    input: JSON.stringify(panel), encoding: 'utf8', timeout: 30000
  });
  const result = check();
  assert.equal(result.status, 0, result.stderr);
  const move = panel.timelines.find(row => row.turns.length).turns[0];
  move.action = move.action === 'finish' ? 'start-api' : 'finish';
  assert.match(check().stderr, /does not match/);
  panel.timelines[0] = panel.timelines[1];
  assert.match(check().stderr, /Missing or duplicate|Review comparison/);
});

test('external example chooses one action from the public turn and respects write prerequisites', () => {
  const observation = {services: {proxy: 'running', api: 'running', redis: 'running'},
    health: 200, http: 404, read: false, preserved: false, write: false};
  function decide() {
    const run = spawnSync(process.execPath, ['examples/interactive.cjs', JSON.stringify({observation})],
      {encoding: 'utf8', timeout: 5000});
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout);
  }
  assert.deepEqual(decide(), {action: 'restore-capacity'});
  observation.write = true;
  assert.deepEqual(decide(), {action: 'restore-value'});
  Object.assign(observation, {http: 200, read: true, preserved: true});
  assert.deepEqual(decide(), {action: 'finish'});
});
