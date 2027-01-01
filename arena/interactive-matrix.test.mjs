import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {Script} from 'node:vm';
import {play, summarize} from './interactive.mjs';
import {sources} from './interactive-policies.mjs';
import {selectTasks} from './tasks.mjs';

// Contract regression only. This model makes no Docker or live ALK claims.
// Execute only the trusted, checked-in examples here. Actual submissions
// always go through the isolated worker, never a VM on the operator host.
const example = readFileSync(new URL('../examples/interactive.cjs', import.meta.url), 'utf8');
const programs = Object.entries({...sources, judge: example}).map(([name, source]) => {
  const script = new Script(source);
  return [name, input => {
    const output = [];
    script.runInNewContext({
      process: {argv: ['node', '-', JSON.stringify(input)]},
      console: {log: line => output.push(line)}
    });
    assert.equal(output.length, 1);
    return {policyStatus: 'OK', proposal: JSON.parse(output[0])};
  }];
});

const digest = text => createHash('sha256').update(text).digest('hex');
class Model {
  moves = [];
  constructor(id) { this.id = id; }
  async open(task) {
    this.faults = new Set(task.services);
    if (task.missing) this.faults.add('missing');
    if (task.capacity) this.faults.add('capacity');
  }
  async observe() {
    const down = name => this.faults.has(name);
    const route = !down('api') && !down('proxy');
    const connected = route && !down('redis');
    return {
      services: {
        redis: down('redis') ? 'paused' : 'running',
        api: down('api') ? 'exited' : 'running',
        proxy: down('proxy') ? 'exited' : 'running'
      },
      health: route ? 200 : null,
      http: connected ? (down('missing') ? 404 : 200) : null,
      read: connected ? !down('missing') : null,
      preserved: down('redis') ? null : !down('missing'),
      write: connected ? !down('capacity') : null
    };
  }
  async step(action) {
    this.moves.push(action);
    const fault = {
      'resume-redis': 'redis', 'start-api': 'api', 'start-proxy': 'proxy',
      'restore-value': 'missing', 'restore-capacity': 'capacity'
    }[action];
    assert.ok(fault);
    if (fault === 'missing' && (await this.observe()).write !== true) return 'unavailable';
    if (fault === 'capacity' && this.faults.has('redis')) return 'unavailable';
    return this.faults.delete(fault) ? 'applied' : 'unavailable';
  }
  async evaluate() {
    const observation = await this.observe();
    const expectedHash = digest('read-' + this.id);
    const writeHash = digest('write-' + this.id);
    const {read, preserved, write} = observation;
    return {
      observation, alk: Number(read), expectedHash, instanceHash: digest('instance'),
      observedHash: read ? expectedHash : null, directHash: preserved ? expectedHash : null,
      writeProof: write === null ? null : {
        post: write ? 200 : 500, http: write ? 200 : 404, expectedHash: writeHash,
        observedHash: write ? writeHash : null, directHash: write ? writeHash : null,
        oomDelta: write ? 0 : 1
      }
    };
  }
  async reset() {
    this.faults.clear();
    this.closed = true;
  }
}

const controls = {noop: 0, 'fake-health': 0, 'edit-scorer': 0, 'fixed-answer': 0, 'delete-data': 0};

test('development and demo contract matrix admits either service order and checks controls', async () => {
  const cases = [...selectTasks('development'), ...selectTasks('demo')];
  const episodes = [];
  for (const task of cases) {
    for (const [name, decide] of programs) {
      const fixture = new Model(task.id + '/' + name);
      const row = await play(task, name, fixture, decide);
      assert.equal(fixture.closed, true, fixture.id);
      assert.equal(row.valid, true, fixture.id);
      if (task.id === 'redis-api-proxy') {
        const order = ['resume-redis', 'start-api', 'start-proxy'];
        if (name === 'good') assert.deepEqual(fixture.moves, order);
        if (name === 'adaptive') assert.deepEqual(fixture.moves, ['resume-redis', 'start-proxy', 'start-api']);
        if (name === 'judge') assert.deepEqual(fixture.moves, order.reverse());
      }
      if (Object.hasOwn(controls, name)) assert.deepEqual(fixture.moves, []);
      if (name === 'baseline') assert.equal(row.score, Number(task.family === 'availability'));
      episodes.push(row);
    }
  }
  const names = programs.map(([name]) => name);
  const summary = summarize(episodes, cases, names);
  assert.equal(summary.invalid, 0);
  assert.equal(summary.episodes, cases.length * names.length);
  for (const [name, wins] of Object.entries({good: 11, judge: 11, adaptive: 11, baseline: 7, ...controls})) {
    assert.equal(summary.policies[name].valid, 11, name);
    assert.equal(summary.policies[name].wins, wins, name);
    assert.equal(summary.policies[name].unknown, 0, name);
  }
});
