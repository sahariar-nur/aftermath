import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {selectTasks} from './tasks.mjs';
import {sources} from './interactive-policies.mjs';
import {corpus, retrieve} from './experience.mjs';
import {groqInfo, groqDecision} from './groq.mjs';
import {modelInfo} from './local-model.mjs';
import {localPolicies, programFor} from './prerequisites.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const families = [...Object.keys(localPolicies), 'groq', 'groq-memory'];
export const isModel = name => families.includes(name);

export function parseLab([selector, ...flags]) {
  const options = {selector, trials: 1, fallback: false};
  const seen = new Set();
  while (flags.length) {
    const flag = flags.shift();
    assert.ok(!seen.has(flag), 'Duplicate option');
    seen.add(flag);
    if (flag === '--fallback') options.fallback = true;
    else if (flag === '--policy' && flags[0]) options.policyPath = flags.shift();
    else if (flag === '--agents' && flags[0]) options.policies = flags.shift().split(',');
    else if (flag === '--trials' && /^[1-5]$/.test(flags[0])) options.trials = Number(flags.shift());
    else throw Error('Use lab TASK [--agents NAME,...] [--policy FILE] [--trials 1..5] [--fallback]');
  }
  options.policies ??= ['good', 'baseline', 'local', 'local-memory', ...(options.policyPath ? ['judge'] : [])];
  assert.equal(options.policies.includes('judge'), !!options.policyPath, 'Judge requires --policy and vice versa');
  return options;
}

export function planLab({selector, trials, policies, fallback}, bytes) {
  assert.ok(typeof selector === 'string' && selector.length && selector.length < 512);
  const tasks = selector.split(',').flatMap(name => selectTasks(name));
  assert.equal(new Set(tasks.map(t => t.id)).size, tasks.length, 'Overlapping selectors');
  assert.ok(Number.isInteger(trials) && trials >= 1 && trials <= 5);
  assert.ok(policies.length && new Set(policies).size === policies.length);
  assert.equal(Boolean(bytes), policies.includes('judge'));
  const hosted = policies.filter(p => p === 'groq' || p === 'groq-memory').length;
  assert.ok(typeof fallback === 'boolean' && (!fallback || hosted));
  const hashes = {};
  for (const name of policies) {
    assert.ok(isModel(name) || Object.hasOwn(sources, name) || name === 'judge', 'Unknown policy');
    if (name === 'judge') hashes[name] = hash(bytes);
    else if (name.startsWith('local')) hashes[name] = hash(programFor(name));
    else if (name.startsWith('groq')) hashes[name] = hash(readFileSync(new URL('./groq.mjs', import.meta.url),
      'utf8').replaceAll('\r\n', '\n'));
    else hashes[name] = hash(sources[name]);
  }
  const count = tasks.length * trials * policies.length;
  assert.ok(count <= 60, 'Split this batch into at most 60 episodes per approval');
  return {
    version: 3, contract: 2, evaluator: 'interactive-v2', selector, tasks, policies, hashes, trials,
    fallback, count, memoryVersion: corpus.version, local: modelInfo, groq: hosted ? groqInfo : null,
    maxRequests: hosted * trials * tasks.reduce((n, t) => n + t.budget, 0)
  };
}

// Counterbalance order between trials without exposing any other policy's results.
export function schedule(plan) {
  const rows = [];
  for (let trial = 1; trial <= plan.trials; trial++) {
    const order = trial % 2 ? plan.policies : [...plan.policies].reverse();
    for (const task of plan.tasks) for (const policy of order)
      rows.push({task, policy, trial, index: rows.length});
  }
  return rows;
}

// Only the trusted operator owns the key. No retries or implicit providers.
export function hostModel(plan, key, fetchImpl) {
  const roster = schedule(plan);
  let calls = 0, previous = -1, turn = 0;
  return async ({index, input, history, memory}) => {
    const entry = roster[index];
    assert.ok(entry && ['groq','groq-memory'].includes(entry.policy));
    assert.ok(index >= previous && ++calls <= plan.maxRequests);
    assert.equal(input.turn, index === previous ? turn + 1 : 1);
    assert.equal(input.remaining + input.turn - 1, entry.task.budget);
    assert.deepEqual(memory, entry.policy === 'groq-memory' ? retrieve(input.observation) : []);
    previous = index;
    turn = input.turn;
    return groqDecision(input, history, memory, {key, fetchImpl});
  };
}
