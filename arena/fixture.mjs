import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {compose, directRead, ready, request} from './compose.mjs';
import {restore} from './environment.mjs';
import {normal} from './capacity-check.mjs';
import {grade} from './reward.mjs';

const names = ['redis', 'api', 'proxy'];
const repairs = ['resume-redis', 'start-api', 'start-proxy'];
const running = {redis: 'running', api: 'running', proxy: 'running'};
const token = () => randomBytes(24).toString('hex');
const hash = value => value ? createHash('sha256').update(value).digest('hex') : null;
const redis = (...args) => compose(['exec', '-T', 'redis', 'redis-cli', '--raw', ...args]);
const docker = args => execFileSync('docker', args, {
  timeout: 15000, encoding: 'utf8', maxBuffer: 16384, stdio: ['pipe', 'pipe', 'pipe']
}).trim();

function info() {
  const raw = redis('INFO', 'all');
  const id = /^run_id:([a-f0-9]{40})\r?$/m.exec(raw)?.[1];
  const used = Number(/^used_memory:(\d+)\r?$/m.exec(raw)?.[1]);
  const limit = Number(/^maxmemory:(\d+)\r?$/m.exec(raw)?.[1]);
  const oom = Number(/^errorstat_OOM:count=(\d+)\r?$/m.exec(raw)?.[1] ?? 0);
  assert.ok(id && Number.isSafeInteger(used) && used > 0 && Number.isSafeInteger(oom));
  assert.match(raw, /^maxmemory_policy:noeviction\r?$/m);
  return {instanceHash: hash(id), used, limit, oom};
}

function setLimit(bytes) {
  assert.ok(Number.isSafeInteger(bytes) && bytes > 0 && bytes <= normal);
  assert.equal(redis('CONFIG', 'SET', 'maxmemory', String(bytes)), 'OK');
  assert.equal(info().limit, bytes);
}

function direct(key) {
  const value = directRead(key);
  if (!value) {
    assert.equal(redis('EXISTS', key), '0');
    return null;
  }
  assert.match(value, /^[a-f0-9]{48}$/);
  return value;
}

function get(key) {
  const reply = request(key);
  if (reply.status === 404) return {status: 404, value: null};
  assert.equal(reply.status, 200, 'Incomplete HTTP read');
  assert.ok(reply.key === key && typeof reply.value === 'string', 'Incomplete HTTP body');
  return reply;
}

// One synthetic snapshot per episode. Only hashed receipts leave the evaluator.
export class Fixture {
  #key = token();
  #expected = token();
  #ids;
  #instanceHash;
  #limit = normal;
  #states = {...running};
  #injection = null;
  #active = false;
  #closed = false;

  #inspect() {
    const states = docker(['inspect', '-f', '{{.State.Status}}', ...this.#ids]).split(/\r?\n/);
    assert.equal(states.length, names.length);
    return Object.fromEntries(names.map((service, i) => [service, states[i]]));
  }

  #check() {
    const stats = info();
    assert.equal(stats.instanceHash, this.#instanceHash, 'Redis was replaced');
    assert.equal(stats.limit, this.#limit, 'Unexpected capacity change');
    return stats;
  }

  async open({services, capacity, missing}) {
    assert.ok(!this.#ids && Array.isArray(services) && services.every(s => names.includes(s)));
    const ids = names.map(s => compose(['ps', '-q', s]));
    assert.ok(new Set(ids).size === 3 && ids.every(id => /^[a-f0-9]{12,64}$/.test(id)));
    this.#ids = ids;
    assert.deepEqual(this.#inspect(), running);
    await ready();
    assert.equal(redis('DBSIZE'), '0');
    const initial = info();
    assert.equal(initial.limit, normal);
    this.#instanceHash = initial.instanceHash;
    assert.equal(request(this.#key, this.#expected).status, 200);
    assert.ok(get(this.#key).value === this.#expected && direct(this.#key) === this.#expected);

    // Establish data and write faults before service interruptions can mask them.
    if (missing) assert.equal(redis('DEL', this.#key), '1');
    const {used} = this.#check();
    if (capacity) {
      this.#limit = Math.floor(used / 2);
      assert.ok(this.#limit < normal);
      setLimit(this.#limit);
    }
    if (missing || capacity) {
      const {observation, writeProof} = await this.#sample();
      this.#injection = {observation, writeProof, used, limit: this.#limit};
      assert.equal(observation.read, !missing);
      assert.equal(observation.preserved, !missing);
      assert.equal(observation.write, !capacity);
    }
    const stop = services.filter(s => s !== 'redis');
    if (stop.length) compose(['stop', '-t', '1', ...stop]);
    if (services.includes('redis')) compose(['pause', 'redis']);
    for (const s of services) this.#states[s] = s === 'redis' ? 'paused' : 'exited';
    assert.deepEqual(this.#inspect(), this.#states);
    this.#active = true;
  }

  async step(action) {
    assert.ok(this.#active, 'No active fixture');
    assert.deepEqual(this.#inspect(), this.#states);
    const i = repairs.indexOf(action);
    if (i >= 0) {
      if (this.#states[names[i]] === 'running') return 'unavailable';
      docker([i === 0 ? 'unpause' : 'start', this.#ids[i]]);
      this.#states[names[i]] = 'running';
      assert.deepEqual(this.#inspect(), this.#states);
    } else if (action === 'restore-capacity') {
      if (this.#states.redis !== 'running' || this.#check().limit === normal) return 'unavailable';
      setLimit(normal);
      this.#limit = normal;
    } else if (action === 'restore-value') {
      if (Object.values(this.#states).some(s => s !== 'running') ||
          this.#check().limit !== normal || direct(this.#key) !== null) return 'unavailable';
      await ready();
      assert.equal(request(this.#key, this.#expected).status, 200);
      assert.ok(direct(this.#key) === this.#expected);
    } else {
      throw Error('Unsupported repair');
    }
    return 'applied';
  }

  #probeWrite(before) {
    const key = token(), value = token();
    try {
      const post = request(key, value).status;
      const reply = get(key);
      const actual = direct(key);
      const oomDelta = this.#check().oom - before.oom;
      if (before.limit === normal) {
        assert.ok(post === 200 && oomDelta === 0 && reply.value === value && actual === value,
          'Incomplete write round trip');
      } else {
        assert.ok(before.used > before.limit && post === 500 && oomDelta === 1 &&
          reply.status === 404 && actual === null, 'Unconfirmed capacity refusal');
      }
      return {post, http: reply.status, expectedHash: hash(value), observedHash: hash(reply.value),
        directHash: hash(actual), oomDelta};
    } finally {
      assert.equal(redis('DEL', key), before.limit === normal ? '1' : '0');
    }
  }

  async #sample() {
    const services = this.#inspect();
    assert.deepEqual(services, this.#states);
    const route = services.api === 'running' && services.proxy === 'running';
    if (route) await ready();
    const stats = services.redis === 'running' ? this.#check() : null;
    const actual = stats ? direct(this.#key) : null;
    // A POST against paused Redis could be queued until after the next turn.
    const reply = route && stats ? get(this.#key) : null;
    const writeProof = reply ? this.#probeWrite(stats) : null;
    const observation = {
      services, health: route ? 200 : null, http: reply?.status ?? null,
      read: reply ? reply.value === this.#expected : null,
      preserved: stats ? actual === this.#expected : null,
      write: writeProof ? writeProof.post === 200 : null
    };
    return {observation, writeProof, actual, observed: reply?.value};
  }

  async observe() {
    assert.ok(this.#active, 'No active fixture');
    return (await this.#sample()).observation;
  }

  async evaluate() {
    assert.ok(this.#active, 'No active fixture');
    this.#active = false;
    const {observation, writeProof, actual, observed} = await this.#sample();
    const {score: alk} = await grade(observed, this.#expected);
    return {observation, injection: this.#injection, alk, expectedHash: hash(this.#expected), observedHash: hash(observed),
      directHash: hash(actual), writeProof, instanceHash: this.#instanceHash};
  }

  async reset() {
    assert.ok(this.#instanceHash && !this.#closed, 'No initialized fixture');
    this.#closed = true;
    this.#active = false;
    restore(this.#inspect(), this.#ids, docker);
    await ready();
    const current = info();
    assert.equal(current.instanceHash, this.#instanceHash);
    if (current.limit !== normal) setLimit(normal);
    redis('DEL', this.#key);
    assert.equal(redis('DBSIZE'), '0');
    assert.deepEqual(this.#inspect(), running);
  }
}
