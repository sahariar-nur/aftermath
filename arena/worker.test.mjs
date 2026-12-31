import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {runJudge} from './worker.mjs';

const project = 'af-01234567-89ab-cdef-0123-456789abcdef';
const image = 'sha256:' + 'a'.repeat(64);
const id = 'b'.repeat(64);
const source = 'console.log(JSON.stringify({plan:["start-api"]}))';
const services = {redis: 'running', api: 'exited', proxy: 'running'};
const observation = {services};
const reply = (stdout, status = 0) => ({stdout: Buffer.from(stdout), stderr: Buffer.alloc(0), status});
const valid = reply('{"plan":["start-api"]}\n');
const refused = policyStatus => ({proposal: null, policyStatus});
const infrastructure = {message: 'JUDGE_INFRASTRUCTURE'};

function fixture(t) {
  const calls = [];
  const responses = {create: reply(id + '\n'), start: valid, rm: reply(id + '\n')};
  responses.inspect = reply(image + '|1000:1000|none|true|false|0|134217728|500000000|32|none');
  t.mock.method(childProcess, 'spawnSync', (command, args, options) => {
    calls.push({command, args, options});
    const response = responses[args[0]];
    if (response instanceof Error) throw response;
    return response;
  });
  for (const [key, value] of Object.entries({ARENA_ID: project, JUDGE_IMAGE: image})) {
    const before = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (before === undefined) delete process.env[key];
      else process.env[key] = before;
    });
  }
  return {calls, responses};
}

test('isolated Node receives only service states on argv and the program on stdin', t => {
  const {calls} = fixture(t);
  const result = runJudge(source, {services: {...services, extra: 1}, extra: 2});
  assert.deepEqual(result, {proposal: {plan: ['start-api']}, policyStatus: 'OK'});
  assert.equal(calls.length, 4);
  const [create, inspect, start, remove] = calls;
  assert.equal(inspect.args.at(-1), id);
  assert.deepEqual(create.args.slice(-5), ['--entrypoint', 'node', image, '-', JSON.stringify(observation)]);
  assert.deepEqual(create.args.slice(0, 7), ['create', '-i', '--pull=never', '--name', project + '-judge',
    '--label', 'com.docker.compose.project=' + project]);
  assert.equal(create.options.input, '');
  assert.ok(create.args.includes('--read-only'));
  for (const [flag, expected] of Object.entries({
    '--network': 'none', '--ipc': 'none', '--cap-drop': 'ALL', '--security-opt': 'no-new-privileges',
    '--user': '1000:1000', '--log-driver': 'none', '--memory': '128m', '--memory-swap': '128m',
    '--cpus': '0.5', '--pids-limit': '32'
  })) assert.equal(create.args[create.args.indexOf(flag) + 1], expected);
  assert.ok(!create.args.some(arg => /^(-v|-e|--(mount|volume|env|privileged|device))/.test(arg)));
  assert.deepEqual(start.args, ['start', '-ai', id]);
  assert.equal(start.options.input, source);
  assert.deepEqual(remove.args, ['rm', '-f', id]);
  for (const {command, options} of calls) {
    assert.equal(command, 'docker');
    assert.deepEqual(Object.keys(options.env).sort(), ['DOCKER_CONFIG', 'PATH']);
    assert.equal(options.timeout, 5000);
    assert.equal(options.maxBuffer, 4096);
    assert.equal(options.killSignal, 'SIGKILL');
    assert.ok(!options.shell);
  }
});

test('configuration mismatch prevents execution and still removes the captured ID', t => {
  const {calls, responses} = fixture(t);
  responses.inspect = reply('unexpected settings');
  assert.throws(() => runJudge(source, observation), infrastructure);
  assert.deepEqual(calls.map(call=>call.args[0]), ['create','inspect','rm']);
});

test('reject invalid inputs or missing image pin before create', t => {
  const {calls} = fixture(t);
  assert.deepEqual(runJudge('é'.repeat(8193), observation), refused('INVALID'));
  assert.deepEqual(runJudge('', observation), refused('INVALID'));
  assert.throws(() => runJudge(source, {}), infrastructure);
  process.env.JUDGE_IMAGE = 'node:20-bookworm-slim';
  assert.throws(() => runJudge(source, observation), infrastructure);
  assert.deepEqual(calls, []);
});

test('require a single exact plan envelope and bounded string array', t => {
  const {responses} = fixture(t);
  for (const text of ['', 'null', '[]', '{"plan":null}', '{"plan":[1]}', '{"plan":[],"other":0}',
    '{"plan":[],"plan":[]}', '{"plan":[]}{}', '{"plan":["a","b","c","d"]}', 'note\n{"plan":[]}']) {
    responses.start = reply(text);
    assert.deepEqual(runJudge(source, observation), refused('INVALID'));
  }
  responses.start = reply(' { "plan" : [ ] } \n');
  assert.deepEqual(runJudge(source, observation), {proposal: {plan: []}, policyStatus: 'OK'});
});

test('cleanup by full ID on timeout, output overflow and runtime errors', t => {
  const {calls, responses} = fixture(t);
  for (const [response, expected] of [
    [{error: {code: 'ETIMEDOUT'}}, 'TIMEOUT'],
    [{error: {code: 'ENOBUFS'}}, 'OUTPUT_LIMIT'],
    [{...valid, stderr: Buffer.alloc(4096)}, 'OUTPUT_LIMIT'],
    [{...valid, status: 1}, 'ERROR']
  ]) {
    responses.start = response;
    assert.deepEqual(runJudge(source, observation), refused(expected));
    assert.deepEqual(calls.at(-1).args, ['rm', '-f', id]);
    calls.length = 0;
  }
});

test('CLI failures throw a fixed infrastructure error after cleanup', t => {
  const {calls, responses} = fixture(t);
  for (const failure of [new Error('CLI failure'), {error: {code: 'ENOENT'}}]) {
    responses.start = failure;
    assert.throws(() => runJudge(source, observation), infrastructure);
    assert.deepEqual(calls.at(-1).args, ['rm', '-f', id]);
    calls.length = 0;
  }
});

test('never remove by name after failed create, never accept a plan after failed cleanup', t => {
  const {calls, responses} = fixture(t);
  for (const response of [reply(id, 125), reply(''), reply(id.slice(0, 12))]) {
    responses.create = response;
    assert.throws(() => runJudge(source, observation), infrastructure);
    assert.deepEqual(calls.map(({args}) => args[0]), ['create']);
    calls.length = 0;
  }
  responses.create = reply(id);
  responses.rm = reply('', 1);
  assert.throws(() => runJudge(source, observation), infrastructure);
});
