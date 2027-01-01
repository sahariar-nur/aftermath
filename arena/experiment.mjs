import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {selectTasks} from './tasks.mjs';
import {sources} from './interactive-policies.mjs';
import {normal} from './capacity-check.mjs';
import {summarize} from './interactive.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');

export function parseArgs(args) {
  const [selector, ...flags] = args;
  selectTasks(selector);
  let agent, policyPath;
  while (flags.length) {
    const flag = flags.shift();
    if (flag === '--matrix' && !agent) agent = 'matrix';
    else if (flag === '--agent' && !agent && Object.hasOwn(sources, flags[0])) agent = flags.shift();
    else if (flag === '--policy' && !policyPath && flags[0]) policyPath = flags.shift();
    else throw Error('Use interactive TASK [--agent NAME | --matrix] [--policy FILE]');
  }
  if (!selector || (policyPath && agent && agent !== 'matrix')) throw Error('Choose a task and one policy or --matrix');
  return {selector, agent: agent ?? (policyPath ? 'judge' : 'good'), policyPath};
}

// Bind the complete task matrix and exact worker programs before approval.
// A single-policy run is also a matrix, with the same runner and verifier.
export function design({selector, agent}, bytes) {
  const tasks = selectTasks(selector);
  const programs = bytes ? {...sources, judge: bytes.toString('utf8')} : sources;
  const policies = agent === 'matrix' ? Object.keys(programs) : [agent];
  assert.ok(policies.every(name => Object.hasOwn(programs, name)));
  const hashes = Object.fromEntries(policies.map(name => [name, digest(programs[name])]));
  return {version: 2, selector, agent, tasks, policies, hashes};
}

export function verifyStudy(study, rows) {
  const {tasks, policies} = study;
  const totals = summarize(rows, tasks, policies);
  for (const row of rows) {
    assert.equal(row.programHash, study.hashes[row.policy]);
    if (!row.valid) continue;
    const {task, final} = row;
    if (!task.capacity && !task.missing) {
      assert.equal(final.injection, null);
      continue;
    }
    const {observation, writeProof, used, limit} = final.injection;
    assert.deepEqual(observation, {
      services: {redis: 'running', api: 'running', proxy: 'running'}, health: 200,
      http: task.missing ? 404 : 200, read: !task.missing, preserved: !task.missing, write: !task.capacity
    });
    assert.ok(Number.isSafeInteger(used) && used > 0);
    assert.equal(limit, task.capacity ? Math.floor(used / 2) : normal);
    assert.match(writeProof.expectedHash, /^[a-f0-9]{64}$/);
    const value = task.capacity ? null : writeProof.expectedHash;
    assert.deepEqual(writeProof, {post: task.capacity ? 500 : 200, http: task.capacity ? 404 : 200,
      expectedHash: writeProof.expectedHash, observedHash: value, directHash: value, oomDelta: Number(task.capacity)});
  }
  return totals;
}
