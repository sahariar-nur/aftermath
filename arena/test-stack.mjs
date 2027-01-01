import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {normal} from './capacity-check.mjs';

// Test only the adapter and the real local evaluator. No Docker daemon here.
export function boundary(t) {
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

// Only bundled programs in tests and offline practice. External programs always require Docker.
export function bundledWorker(source, input) {
  let output;
  new Script(source).runInNewContext({process: {argv: ['node', '-', JSON.stringify(input)]},
    console: {log: text => { output = JSON.parse(text); }}});
  return {policyStatus: 'OK', proposal: {action: output.action}, claim: output.claim};
}
