// Paired offline sweep of all minimum-budget combinations outside the twelve
// named tasks and the extra composition in the published five-task panel.
// This is regression evidence, not a blind evaluation or a Docker benchmark.
import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {createHash} from 'node:crypto';
import {Fixture} from './fixture.mjs';
import {boundary} from './test-stack.mjs';
import {play, summarize} from './interactive.mjs';
import {selectTasks} from './tasks.mjs';
import {localDecision, modelInfo} from './local-model.mjs';
import {corpus, retrieve} from './experience.mjs';
import {prerequisiteDecision} from './prerequisites.mjs';

const faults = ['redis', 'api', 'proxy', 'capacity', 'missing'];
const tasks = [];
for (let mask = 1; mask < 2 ** faults.length; mask++) {
  const chosen = faults.filter((_, i) => mask & (1 << i));
  const [task] = selectTasks('judge:' + chosen.join('+') + ':' + chosen.length);
  if (task.split === 'judge' && task.id !== 'judge:api+proxy+missing:3') tasks.push(task);
}
assert.equal(tasks.length, 18);
const policies = ['local', 'filtered', 'local-memory', 'filtered-memory'];
const plan = {mode: 'simulation', contract: 2, modelInfo, memoryVersion: corpus.version,
  filterSHA256: createHash('sha256').update(prerequisiteDecision.toString()).digest('hex'),
  tasks: tasks.map(t => t.id), policies};
const rows = [];
let restore;
boundary({mock, after: fn => {restore = fn;}});
try {
  for (const task of tasks) for (const policy of policies) {
    const choose = policy.startsWith('filtered') ? prerequisiteDecision : localDecision;
    const row = await play(task, policy, new Fixture(), (input, past) => {
      const memory = policy.endsWith('-memory') ? retrieve(input.observation) : [];
      const {action} = choose(input, past, memory);
      return {policyStatus: 'OK', proposal: {action}};
    });
    rows.push(row);
  }
} finally {
  restore();
}
const totals = summarize(rows, tasks, policies);
const results = rows.map(row => ({task: row.task.id, policy: row.policy, score: row.score,
  actions: row.turns.map(({action, result}) => ({action, result}))}));
console.log(JSON.stringify({plan, totals, results}, null, 2));
if (totals.invalid) process.exitCode = 1;
