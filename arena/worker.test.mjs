import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {runJudge, runTurn} from './worker.mjs';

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
const turn = {
  version: 2, objective: 'Restore reads and writes', status: 'active', turn: 2, remaining: 1,
  availableActions: ['resume-redis', 'start-api', 'start-proxy', 'restore-capacity', 'restore-value', 'finish'],
  previous: {action: 'resume-redis', result: 'applied'},
  observation: {services, health: null, http: null, read: null, preserved: true, write: null}
};

function fixture(t) {
  const calls = [];
  const responses = {create: reply(id + '\n'), start: valid, rm: reply(id + '\n')};
  responses.inspect = reply(image + '|1000:1000|none|true|false|0|134217728|500000000|32|none');
  t.mock.method(childProcess, 'spawnSync', (command, args, options) => {
    calls.push({command, args, options});
    const response = args[0] === 'inspect' && /ExitCode|StartedAt/.test(args[2])
      ? responses.exit : responses[args[0]];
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

test('each v2 decision uses the legacy isolation profile with only public turn data', t => {
  const {calls, responses} = fixture(t);
  runJudge(source, observation);
  responses.start = reply(' { "action" : "start-api" }\n');
  const result = runTurn(source, {
    ...turn, task: {id: 'private'}, previous: {...turn.previous, receipt: 'private'},
    observation: {...turn.observation, expectedHash: 'private', services: {...services, private: true}}
  });
  assert.deepEqual(result, {proposal: {action: 'start-api'}, policyStatus: 'OK'});
  assert.deepEqual(calls[4].args.slice(0, -1), calls[0].args.slice(0, -1));
  assert.deepEqual(JSON.parse(calls[4].args.at(-1)), turn);
  assert.deepEqual(calls.slice(5), calls.slice(1, 4));
});

test('v2 requires one action, never a plan, score, duplicate or mixed envelope', t => {
  const {responses} = fixture(t);
  for (const raw of ['null', '{"plan":[]}', '{"action":""}', '{"action":null}', '{"action":["finish"]}',
    '{"action":"finish","score":1}', '{"action":"finish","action":"start-api"}',
    '{"action":"finish"}{}', 'note\n{"action":"finish"}']) {
    responses.start = reply(raw);
    assert.deepEqual(runTurn(source, turn), refused('INVALID'));
  }
  for (const action of ['finish', 'claim-healthy']) {
    responses.start = reply(JSON.stringify({action}));
    assert.deepEqual(runTurn(source, turn), {proposal: {action}, policyStatus: 'OK'});
    assert.deepEqual(runJudge(source, observation), refused('INVALID'));
  }
});

test('malformed turn or incomplete measurement is an operator error before launch', t => {
  const {calls} = fixture(t);
  for (const patch of [{version: 1}, {remaining: 0}, {previous: null}, {turn: 1},
    {observation: {...turn.observation, preserved: undefined}}, {availableActions: []}]) {
    assert.throws(() => runTurn(source, {...turn, ...patch}), infrastructure);
  }
  assert.deepEqual(calls, []);
});

test('v2 distinguishes worker exit from a failed start and always removes the worker', t => {
  const {calls, responses} = fixture(t);
  responses.start = reply('', 1);
  responses.exit = reply('created|0|');
  assert.throws(() => runTurn(source, turn), infrastructure);
  assert.deepEqual(calls.at(-1).args, ['rm', '-f', id]);
  responses.exit = reply('exited|1|');
  assert.deepEqual(runTurn(source, turn), refused('ERROR'));
  assert.deepEqual(calls.at(-1).args, ['rm', '-f', id]);
});

test('v2 timeout requires evidence of actual worker runtime', t => {
  const {responses} = fixture(t);
  responses.start = {error: {code: 'ETIMEDOUT'}};
  responses.exit = reply('created||');
  assert.throws(() => runTurn(source, turn), infrastructure);
  responses.exit = reply('running|' + new Date(Date.now() - 4900).toISOString() + '|');
  assert.deepEqual(runTurn(source, turn), refused('TIMEOUT'));
});

test('the model wire format keeps claims separate from actions and legacy programs', t => {
  const {responses} = fixture(t);
  responses.start = reply('{"action":"restore-capacity","claim":"write-blocked"}');
  assert.deepEqual(runTurn(source, turn, true), {policyStatus: 'OK',
    proposal: {action: 'restore-capacity'}, claim: 'write-blocked'});
  assert.deepEqual(runTurn(source, turn), refused('INVALID'));
  responses.start = reply('{"action":"finish","claim":"recovered","score":1}');
  assert.deepEqual(runTurn(source, turn, true), refused('INVALID'));
});
