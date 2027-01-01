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
