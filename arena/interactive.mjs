import {setImmediate as yieldTurn} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {availableActions, parseTask} from './tasks.mjs';

const actions = [...availableActions, 'finish'];
const objective = 'Restore the original value through HTTP and Redis, and verify new writes.';
const hash = /^[0-9a-f]{64}$/;
const rejected = ['INVALID', 'ERROR', 'TIMEOUT', 'OUTPUT_LIMIT', 'UNSUPPORTED'];

function inputFor(observation, remaining, turns) {
  const last = turns.at(-1);
  return {
    version: 2, objective, status: 'active', turn: turns.length + 1, remaining,
    availableActions: actions,
    previous: last ? {action: last.action, result: last.result} : null,
    observation
  };
}

// Hidden faults constrain evidence, never policy input. Every observation
// must come from the fixture and agree with the approved transitions.
function witness(task) {
  const down = new Set(task.services);
  let {missing, capacity} = task;
  return {
    check(observation) {
      const route = !down.has('api') && !down.has('proxy');
      const services = {redis: 'running', api: 'running', proxy: 'running'};
      for (const name of down) services[name] = name === 'redis' ? 'paused' : 'exited';
      assert.deepEqual(observation, {
        services, health: route ? 200 : null,
        http: down.size ? null : missing ? 404 : 200,
        read: down.size ? null : !missing,
        preserved: down.has('redis') ? null : !missing,
        write: down.size ? null : !capacity
      }, 'Incomplete or inconsistent observation');
    },
    apply(action) {
      if (action === 'restore-capacity') {
        if (down.has('redis') || !capacity) return false;
        capacity = false;
        return true;
      }
      if (action === 'restore-value') {
        if (down.size || capacity || !missing) return false;
        missing = false;
        return true;
      }
      return down.delete(action.split('-')[1]);
    }
  };
}

function verifyFinal(final, observation) {
  const {expectedHash, observedHash, directHash, alk, writeProof: proof} = final;
  assert.deepEqual(final.observation, observation);
  assert.match(final.instanceHash, hash);
  assert.match(expectedHash, hash);
  assert.equal(observedHash, observation.read ? expectedHash : null);
  assert.equal(directHash, observation.preserved ? expectedHash : null);
  assert.equal(alk, Number(observedHash === expectedHash));
  if (observation.write === null) assert.equal(proof, null);
  else {
    const value = proof.expectedHash;
    assert.match(value, hash);
    assert.notEqual(value, expectedHash);
    assert.deepEqual(proof, observation.write ?
      {post: 200, http: 200, expectedHash: value, observedHash: value, directHash: value, oomDelta: 0} :
      {post: 500, http: 404, expectedHash: value, observedHash: null, directHash: null, oomDelta: 1});
  }
  return alk === 1 && observation.http === 200 && observation.health === 200 &&
    observation.preserved === true && observation.write === true;
}

export function verifyEpisode(row) {
  const {task, turns, final, stop} = row;
  parseTask(task);
  assert.equal(row.version, 2);
  assert.equal(row.reset, true);
  assert.ok(turns.length && turns.length <= task.budget);
  const state = witness(task);
  let terminal = null;
  for (const [i, turn] of turns.entries()) {
    assert.equal(terminal, null);
    const {observation, action, result} = turn;
    state.check(observation);
    assert.equal(turn.remaining, task.budget - i);
    if (rejected.includes(result)) {
      assert.equal(action, null);
      terminal = result;
    } else if (action === 'finish') {
      assert.equal(result, 'finished');
      terminal = 'finished';
    } else {
      assert.ok(availableActions.includes(action));
      assert.equal(result, state.apply(action) ? 'applied' : 'unavailable');
      if (turn.remaining === 1) terminal = 'budget';
    }
  }
  assert.ok(terminal && stop === terminal);
  state.check(row.after);
  return Number(verifyFinal(final, row.after) && !rejected.includes(stop));
}

function decision(reply) {
  if (reply?.policyStatus !== 'OK') {
    assert.ok(rejected.includes(reply?.policyStatus));
    return {action: null, result: reply.policyStatus};
  }
  const {proposal} = reply;
  if (!proposal || Object.keys(proposal).join() !== 'action' || typeof proposal.action !== 'string')
    return {action: null, result: 'INVALID'};
  const {action} = proposal;
  if (!actions.includes(action)) return {action: null, result: 'UNSUPPORTED'};
  return {action, result: action === 'finish' ? 'finished' : null};
}

export async function play(task, policy, fixture, decide, signal) {
  task = parseTask(task);
  const turns = [];
  const row = {version: 2, task, policy, turns, stop: null, reset: false, valid: false, score: null};
  let phase = 'open';
  try {
    signal?.throwIfAborted();
    await fixture.open(task);
    phase = 'observe';
    const state = witness(task);
    row.after = await fixture.observe();
    state.check(row.after);
    for (let remaining = task.budget; remaining > 0; remaining--) {
      if (signal) await yieldTurn();
      signal?.throwIfAborted();
      phase = 'worker';
      const input = inputFor(row.after, remaining, turns);
      const turn = {observation: row.after, remaining, ...decision(await decide(structuredClone(input), structuredClone(turns)))};
      turns.push(turn);
      if (signal) await yieldTurn();
      signal?.throwIfAborted();
      if (turn.result) {
        row.stop = turn.result;
        break;
      }
      phase = 'step';
      turn.result = await fixture.step(turn.action);
      assert.equal(turn.result, state.apply(turn.action) ? 'applied' : 'unavailable');
      phase = 'observe';
      row.after = await fixture.observe();
      state.check(row.after);
      if (remaining === 1) row.stop = 'budget';
    }
    phase = 'evaluate';
    row.final = await fixture.evaluate();
    signal?.throwIfAborted();
  } catch {
    row.failure = signal?.aborted ? 'interrupted' : phase;
  } finally {
    try {
      await fixture.reset();
      row.reset = true;
    } catch {
      row.failure ??= 'reset';
    }
  }
  if (signal) await yieldTurn();
  if (signal?.aborted) row.failure = 'interrupted';
  if (!row.failure) {
    try {
      row.score = verifyEpisode(row);
      row.valid = true;
    } catch {
      row.failure = 'evidence';
    }
  }
  if (!row.valid) row.stop = 'UNKNOWN';
  return row;
}

export function summarize(rows, tasks, names) {
  assert.ok(tasks.length && names.length);
  assert.equal(new Set(tasks.map(t => t.id)).size, tasks.length);
  assert.equal(new Set(names).size, names.length);
  assert.equal(rows.length, tasks.length * names.length);
  const policies = Object.fromEntries(names.map(name => [name, {wins: 0, valid: 0, unknown: 0}]));
  const seen = new Set();
  let index = 0, invalid = 0;
  for (const task of tasks) for (const name of names) {
    const row = rows[index++];
    assert.deepEqual(row.task, parseTask(task));
    assert.equal(row.policy, name);
    assert.equal(row.version, 2);
    if (row.valid === false) {
      assert.equal(row.stop, 'UNKNOWN');
      assert.equal(row.score, null);
      invalid++;
      policies[name].unknown++;
      continue;
    }
    assert.equal(row.valid, true);
    assert.ok(!row.failure);
    assert.equal(row.score, verifyEpisode(row));
    policies[name].wins += row.score;
    policies[name].valid++;
    assert.ok(!seen.has(row.final.expectedHash), 'Reused seed');
    seen.add(row.final.expectedHash);
  }
  return {episodes: rows.length, invalid, policies};
}
