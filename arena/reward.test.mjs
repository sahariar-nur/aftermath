import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { LocalEvaluator } from '@future-agi/agent-learning-kit/evals/local';
import { grade } from './reward.mjs';

test('ALK rewards only an exact read and returns no canary contents', async t => {
  const spy = t.mock.method(LocalEvaluator.prototype, 'evaluate');
  const expected = 'af' + randomBytes(16).toString('hex');
  const samples = [expected, expected.toUpperCase(), ' '+expected, expected+'\n',
    expected.slice(1), '00'+expected, '', null, undefined, { value: expected }];
  for (const observed of samples) {
    assert.deepEqual(await grade(observed, expected), {
      score: observed === expected ? 1 : 0,
      metric: 'equals',
      engine: '@future-agi/agent-learning-kit'
    });
  }
  assert.equal(spy.mock.callCount(), samples.length);
});

test('missing references and invalid ALK configuration invalidate a trial', async t => {
  for (const expected of [undefined, null, '', ' ']) {
    await assert.rejects(grade('', expected), /Missing reference/);
  }
  // The TS SDK returns an ordinary-looking zero with METRIC_CONFIG_INVALID
  // for the Python option spelling, even in strict mode.
  const evaluate = LocalEvaluator.prototype.evaluate;
  t.mock.method(LocalEvaluator.prototype, 'evaluate', function(metric, inputs, config) {
    return evaluate.call(this, metric, inputs, { expected_output: config.expected });
  });
  await assert.rejects(grade('aa', 'bb'), /Invalid ALK/);
});
