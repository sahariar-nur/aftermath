import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import test from 'node:test';
import {localDecision, localProgram, modelInfo} from './local-model.mjs';

const services = {redis: 'running', api: 'running', proxy: 'running'};
const healthy = {services, health: 200, http: 200, read: true, preserved: true, write: true};
const unavailable = {health: null, http: null, read: null, preserved: true, write: null};
const both = {...unavailable, services: {...services, api: 'exited', proxy: 'exited'}};
const input = observation => ({
  version: 2, status: 'active', turn: 1, remaining: 3, observation, previous: null,
  availableActions: ['resume-redis','start-api','start-proxy','restore-value','restore-capacity','finish']
});

test('local supervised policy uses changing evidence and keeps completion separate from uncertainty', () => {
  assert.equal(modelInfo.examples, 7);
  const down = {...unavailable, services: {...services, api: 'exited'}};
  const first = localDecision(input(down));
  assert.deepEqual(first, {action: 'start-api', claim: 'service-down'});
  const previous = {action: first.action, result: 'applied'};
  const second = {...input({...healthy, write: false}), turn: 2, remaining: 2, previous};
  assert.deepEqual(localDecision(second, [{...previous, observation: down}]),
    {action: 'restore-capacity', claim: 'write-blocked'});
  assert.deepEqual(localDecision(input({...healthy, http: 404, read: false, preserved: false})),
    {action: 'restore-value', claim: 'missing'});
  assert.deepEqual(localDecision(input(healthy)), {action: 'finish', claim: 'recovered'});
  assert.deepEqual(localDecision(input({...unavailable, services, health: 200, preserved: null})),
    {action: 'finish', claim: 'uncertain'});
  for (const field of ['read', 'preserved', 'write', 'health', 'http'])
    assert.notEqual(localDecision(input({...healthy, [field]: null})).claim, 'recovered');
});

test('bounded evidence can change a tied decision without updating the model', () => {
  const state = input(both);
  const before = localDecision(state);
  const alternative = before.action === 'start-api' ? 'start-proxy' : 'start-api';
  const memory = [{action: alternative, similarity: 1, success: true, result: 'applied'}];
  assert.equal(localDecision(state, [], memory).action, alternative);
  assert.deepEqual(localDecision(state, [], [{...memory[0], success: false}]), before);
  assert.deepEqual(localDecision(state, [], [{...memory[0], similarity: Infinity}]), before);
  assert.equal(localDecision(state, [], [{...memory[0], action: before.action, result: 'unavailable'}]).action,
    alternative);
  assert.deepEqual(localDecision(state), before);
});

test('an unavailable action is reconsidered only after evidence changes', () => {
  const first = localDecision(input(both));
  const rejected = {action: first.action, result: 'unavailable'};
  const history = [{...rejected, observation: both}];
  assert.notEqual(localDecision({...input(both), previous: rejected}).action, first.action);
  assert.notEqual(localDecision(input(both), history).action, first.action);
  const changed = {...both, services: {...services, [first.action.split('-')[1]]: 'exited'}};
  assert.equal(localDecision(input(changed), history).action, first.action);
});

test('standalone worker matches host inference and includes only relevant history and memory fields', () => {
  // Only this bundled program is evaluated here. The live runner uses Docker.
  const history = [{observation: {...both, privateField: 'EXCLUDE'}, action: 'start-api', result: 'unavailable'}];
  const memory = [{action: 'start-proxy', result: 'applied', success: true, similarity: 1, notes: 'EXCLUDE'}];
  for (const [past, retrieved] of [[[], []], [history, []], [[], memory], [history, memory]]) {
    const source = localProgram(past, retrieved);
    assert.doesNotMatch(source, /EXCLUDE|\r|require\(|import /);
    assert.ok(Buffer.byteLength(source) <= 16384);
    const script = new Script(source);
    for (const state of [input(both), input(healthy), input({...healthy, write: false})]) {
      const lines = [];
      script.runInNewContext({process: {argv: ['node', '-', JSON.stringify(state)]},
        console: {log: line => lines.push(line)}});
      assert.deepEqual(lines.map(line => JSON.parse(line)), [localDecision(state, past, retrieved)]);
    }
  }
});
