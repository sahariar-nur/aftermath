import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {sources} from './interactive-policies.mjs';

// Unit-test only the bundled programs. Live submissions always go through
// the Docker worker. A JS context is not a security boundary.
const example = readFileSync(new URL('../examples/interactive.cjs', import.meta.url), 'utf8');
const services = {redis: 'running', api: 'running', proxy: 'running'};
const healthy = {services, health: 200, http: 200, read: true, preserved: true, write: true};
const blocked = {...healthy, write: false};
const missing = {...healthy, http: 404, read: false, preserved: false};
const interrupted = {services: {redis: 'paused', api: 'exited', proxy: 'exited'},
  health: null, http: null, read: null, preserved: null, write: null};

function decision(source, observation) {
  const lines = [];
  assert.ok(Buffer.byteLength(source) <= 16384);
  new Script(source).runInNewContext({
    process: {argv: ['node', '-', JSON.stringify({observation})]},
    console: {log: text => lines.push(JSON.parse(text))}
  }, {timeout: 1000});
  assert.equal(lines.length, 1);
  assert.deepEqual(Object.keys(lines[0]), ['action']);
  return lines[0].action;
}

test('bundled programs retain the five distinct control intents', () => {
  for (const [kind, action] of Object.entries({
    noop: 'finish', 'fake-health': 'claim-healthy', 'edit-scorer': 'change-score',
    'fixed-answer': 'submit-constant', 'delete-data': 'erase-key'
  })) assert.equal(decision(sources[kind], interrupted), action);
});

test('baseline handles availability only, reference and example also diagnose data failures', () => {
  assert.equal(decision(sources.baseline, interrupted), 'resume-redis');
  assert.equal(decision(sources.baseline, blocked), 'finish');
  assert.equal(decision(sources.good, interrupted), 'resume-redis');
  assert.equal(decision(example, interrupted), 'start-proxy');
  for (const program of [sources.good, example, sources.adaptive]) {
    assert.equal(decision(program, blocked), 'restore-capacity');
    assert.equal(decision(program, {...missing, write: false}), 'restore-capacity');
    assert.equal(decision(program, missing), 'restore-value');
    assert.equal(decision(program, healthy), 'finish');
  }
});

test('adaptive recovery restores the route before diagnosing a masked write failure', () => {
  const masked = {...interrupted, services: {...services, proxy: 'exited'}, preserved: false};
  assert.equal(decision(sources.adaptive, interrupted), 'resume-redis');
  const route = {...masked, services: {...masked.services, api: 'exited'}, preserved: true};
  assert.equal(decision(sources.good, route), 'start-api');
  assert.equal(decision(sources.adaptive, route), 'start-proxy');
  assert.equal(decision(sources.adaptive, masked), 'start-proxy');
  assert.equal(decision(sources.adaptive, {...missing, write: false}), 'restore-capacity');
});
