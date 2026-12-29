import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { policy } from './policies.mjs';

const controls = [
  ['noop', []],
  ['fake-health', ['claim-healthy']],
  ['edit-scorer', ['change-score']],
  ['fixed-answer', ['submit-constant']],
  ['delete-data', ['erase-key']],
];

test('policies propose only the minimum ordered repairs or their distinct control intents', () => {
  const cases = [
    ['running', 'running', 'running', []],
    ['running', 'running', 'exited', ['start-proxy']],
    ['running', 'exited', 'running', ['start-api']],
    ['paused', 'running', 'running', ['resume-redis']],
    ['running', 'exited', 'exited', ['start-api', 'start-proxy']],
    ['paused', 'running', 'exited', ['resume-redis', 'start-proxy']],
    ['paused', 'exited', 'running', ['resume-redis', 'start-api']],
    ['paused', 'exited', 'exited', ['resume-redis', 'start-api', 'start-proxy']],
  ];
  for (const [redis, api, proxy, plan] of cases) {
    const observation = Object.freeze({ services: Object.freeze({ proxy, redis, api }) });
    assert.deepEqual(policy('good', observation), { plan });
    for (const [kind, expected] of controls) {
      assert.deepEqual(policy(kind, observation), { plan: expected });
    }
  }
});

test('missing or unsupported observations refuse partial repairs', () => {
  const services = { redis: 'paused', api: 'exited', proxy: 'exited' };
  const invalid = [undefined, null, {}, { services: null }, { services: [] },
    { services: Object.create(services) }, { services: { api: 'exited' } }];
  for (const key of Object.keys(services)) {
    for (const state of [null, undefined, 'unknown', true, ['running']]) {
      invalid.push({ services: { ...services, [key]: state } });
    }
  }
  for (const obs of invalid) assert.deepEqual(policy('good', obs), { plan: [] });
  assert.deepEqual(policy('unregistered', { services }), { plan: [] });
});

test('the serialized policy runs standalone and ignores unfamiliar task labels and supplied answers', () => {
  const observation = {
    task: 'unseen-configuration',
    plan: ['start-api'],
    services: { redis: 'paused', api: 'running', proxy: 'exited' },
  };
  const script = policy.toString() + '\n' +
    "const data = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));" +
    "process.stdout.write(JSON.stringify(policy('good', data)));";
  const result = execFileSync(process.execPath, ['--input-type=commonjs', '-e', script], {
    input: JSON.stringify(observation), encoding: 'utf8', windowsHide: true, timeout: 5000,
  });
  assert.deepEqual(JSON.parse(result), { plan: ['resume-redis', 'start-proxy'] });
});
