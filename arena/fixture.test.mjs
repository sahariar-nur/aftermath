import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import test from 'node:test';
import {Fixture} from './fixture.mjs';
import {play} from './interactive.mjs';
import {design, verifyStudy} from './experiment.mjs';
import {normal} from './capacity-check.mjs';

// Test only the adapter and the real local evaluator. No Docker daemon here.
function boundary(t) {
  const prior = process.env.ARENA_ID;
  process.env.ARENA_ID = 'af-' + 'a'.repeat(36);
  const ids = {redis: 'a'.repeat(64), api: 'b'.repeat(64), proxy: 'c'.repeat(64)};
  const services = {redis: 'running', api: 'running', proxy: 'running'};
  const db = new Map();
  const state = {services, db, limit: normal, oom: 0, id: 'd'.repeat(40)};
  function redis(command, ...args) {
    assert.equal(services.redis, 'running');
    switch (command) {
      case 'DBSIZE': return String(db.size);
      case 'DEL': return String(Number(db.delete(args[0])));
      case 'EXISTS': return String(Number(db.has(args[0])));
      case 'GET': return db.get(args[0]) ?? '';
      case 'INFO': return ['run_id:' + state.id, 'used_memory:1000000', 'maxmemory:' + state.limit,
        'maxmemory_policy:noeviction', 'errorstat_OOM:count=' + state.oom].join('\r\n');
      case 'CONFIG':
        assert.deepEqual(args.slice(0, 2), ['SET', 'maxmemory']);
        state.limit = Number(args[2]);
        return 'OK';
      default: assert.fail('Unknown Redis operation');
    }
  }
  function api(key, value) {
    assert.equal(services.api, 'running');
    assert.equal(services.proxy, 'running');
    if (!key) return {status: 200, health: true};
    assert.equal(services.redis, 'running');
    if (!value) {
      if (state.noRead) return {status: null};
      return db.has(key) ? {status: 200, key, value: db.get(key)} : {status: 404};
    }
    if (state.limit < 1000000) {
      if (!state.unrelatedError) state.oom++;
      return {status: 500};
    }
    db.set(key, value);
    return {status: 200};
  }
  const mock = t.mock.method(childProcess, 'execFileSync', (file, args) => {
    assert.equal(file, 'docker');
    if (args[0] === 'inspect') {
      assert.deepEqual(args.slice(-3), Object.values(ids));
      return Object.values(services).join('\n');
    }
    if (['unpause', 'start'].includes(args[0])) {
      const name = Object.keys(ids).find(s => ids[s] === args[1]);
      assert.ok(name);
      assert.equal(args[0], name === 'redis' ? 'unpause' : 'start');
      services[name] = 'running';
      return '';
    }
    assert.equal(args[0], 'compose');
    const cmd = args.slice(7);
    switch (cmd[0]) {
      case 'ps': return ids[cmd[2]];
      case 'pause': services.redis = 'paused'; return '';
      case 'stop': for (const s of cmd.slice(3)) services[s] = 'exited'; return '';
      case 'exec': return cmd[2] === 'redis' ? redis(...cmd.slice(5)) : JSON.stringify(api(...cmd.slice(5)));
      default: assert.fail('Unknown Compose operation');
    }
  });
  syncBuiltinESMExports();
  t.after(() => {
    mock.mock.restore();
    syncBuiltinESMExports();
    if (prior === undefined) delete process.env.ARENA_ID;
    else process.env.ARENA_ID = prior;
  });
  return state;
}

test('fixture supports proxy-first repair and never queues writes against paused Redis', async t => {
  const {db} = boundary(t);
  const f = new Fixture();
  await f.open({services: ['redis', 'api', 'proxy']});
  assert.equal(await f.step('start-proxy'), 'applied');
  assert.equal(await f.step('start-api'), 'applied');
  assert.deepEqual(await f.observe(), {
    services: {redis: 'paused', api: 'running', proxy: 'running'},
    health: 200, http: null, preserved: null, read: null, write: null
  });
  assert.equal(await f.step('resume-redis'), 'applied');
  assert.equal(await f.step('resume-redis'), 'unavailable');
  assert.equal(await f.step('restore-value'), 'unavailable');
  await assert.rejects(f.step('unknown'), /Unsupported/);
  const final = await f.evaluate();
  assert.equal(final.alk, 1);
  assert.equal(final.expectedHash, final.directHash);
  assert.equal(final.expectedHash, final.observedHash);
  assert.equal(final.writeProof.expectedHash, final.writeProof.directHash);
  assert.equal(final.writeProof.expectedHash, final.writeProof.observedHash);
  assert.notEqual(final.writeProof.expectedHash, final.expectedHash);
  assert.equal(db.size, 1);
  for (const [key, value] of db) {
    assert.ok(!JSON.stringify(final).includes(key) && !JSON.stringify(final).includes(value));
  }
  await assert.rejects(f.evaluate());
  await f.reset();
  assert.equal(db.size, 0);
  await assert.rejects(f.open({services: ['redis']}));
});

test('read and ALK success do not conceal a real write refusal in the receipt', async t => {
  const state = boundary(t);
  const f = new Fixture();
  await f.open({services: ['api'], capacity: true});
  const masked = await f.observe();
  assert.equal(masked.preserved, true);
  assert.equal(masked.write, null);
  await f.step('start-api');
  const final = await f.evaluate();
  assert.equal(final.alk, 1);
  assert.equal(final.observation.write, false);
  assert.equal(final.injection.limit, Math.floor(final.injection.used / 2));
  assert.equal(final.injection.writeProof.oomDelta, 1);
  assert.deepEqual(final.writeProof, {post: 500, http: 404, expectedHash: final.writeProof.expectedHash,
    observedHash: null, directHash: null, oomDelta: 1});
  await f.reset();
  assert.equal(state.limit, normal);
  const next = new Fixture();
  await next.open({services: [], missing: true});
  const missing = await next.evaluate();
  assert.notEqual(missing.expectedHash, final.expectedHash);
  assert.equal(missing.alk, 0);
  assert.equal(missing.observation.write, true);
  assert.equal(missing.directHash, null);
  assert.equal(missing.observedHash, null);
  await next.reset();
});

test('restore uses the original snapshot only after capacity and route allow it', async t => {
  const {db} = boundary(t);
  const f = new Fixture();
  await f.open({services: ['proxy'], missing: true, capacity: true});
  assert.equal(await f.step('restore-value'), 'unavailable');
  await f.step('start-proxy');
  const before = await f.observe();
  assert.equal(before.http, 404);
  assert.equal(before.preserved, false);
  assert.equal(before.write, false);
  assert.equal(await f.step('restore-value'), 'unavailable');
  await f.step('restore-capacity');
  assert.equal((await f.observe()).write, true);
  assert.equal(db.size, 0);
  await f.step('restore-value');
  assert.equal((await f.evaluate()).alk, 1);
  await f.reset();
});

test('measurement failures, lost Redis identity and leftover keys invalidate evidence', async t => {
  const state = boundary(t);
  const f = new Fixture();
  await f.open({services: [], capacity: true});
  state.unrelatedError = true;
  await assert.rejects(f.observe(), /Unconfirmed capacity refusal/);
  state.noRead = true;
  await assert.rejects(f.observe(), /Incomplete HTTP read/);
  state.id = 'e'.repeat(40);
  await assert.rejects(f.evaluate(), /Redis was replaced/);
  state.id = 'd'.repeat(40);
  state.db.set('other', 'residual');
  await assert.rejects(f.reset());
  assert.equal(state.db.get('other'), 'residual');
});

test('capacity evidence survives successful repair and is verified again on the operator', async t => {
  boundary(t);
  const study = design({selector: 'api-capacity', agent: 'good'});
  const row = await play(study.tasks[0], 'good', new Fixture(), ({observation}) => ({
    policyStatus: 'OK', proposal: {action: observation.write === false ? 'restore-capacity' : 'start-api'}
  }));
  row.programHash = study.hashes.good;
  assert.equal(verifyStudy(study, [row]).policies.good.wins, 1);
  assert.equal(row.final.injection.writeProof.post, 500);
  assert.equal(row.final.writeProof.post, 200);
  row.final.injection.writeProof.oomDelta = 0;
  assert.throws(() => verifyStudy(study, [row]));
});
