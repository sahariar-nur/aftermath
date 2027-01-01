import test from 'node:test';
import assert from 'node:assert/strict';
import {groqDecision, groqInfo} from './groq.mjs';
import {availableActions} from './tasks.mjs';

const services = {redis: 'running', api: 'running', proxy: 'running'};
const observation = {services, health: 200, http: 200, read: true, preserved: true, write: false};
const input = {
  version: 2, status: 'active', turn: 1, remaining: 2, previous: null, observation,
  objective: 'Restore the original value through HTTP and Redis, and verify new writes.',
  availableActions: [...availableActions, 'finish']
};
const key = 'fixture-only';
const decision = {action: 'restore-capacity', claim: 'write-blocked'};
const complete = (value = decision) => ({
  model: groqInfo.model, choices: [{finish_reason: 'stop', message: {content: JSON.stringify(value)}}],
  usage: {prompt_tokens: 400, completion_tokens: 100}
});
const request = value => groqDecision(input, [], [], {key, fetchImpl: async () => Response.json(value)});

test('one strict structured request per observed turn, without evaluator metadata', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({url, options});
    return calls.length === 1 ? Response.json(complete()) :
      Response.json(complete({claim: 'recovered', action: 'finish'}));
  };
  const first = await groqDecision(input, [], [], {key, fetchImpl});
  assert.deepEqual(first, {model: groqInfo.model, status: 'OK', called: true,
    usage: {input: 400, output: 100}, decision});
  const previous = {action: decision.action, result: 'applied', score: 'private'};
  const after = {...observation, write: true, services: {...services, id: 'private'}};
  const next = {...input, observation: after, turn: 2, remaining: 1, previous, task: 'private'};
  const history = [{...previous, observation: {...observation, expectedHash: 'private'}}];
  const memory = [{...history[0], after, similarity: 1, success: true, episode: 'private'}];
  const second = await groqDecision(next, history, memory, {key, fetchImpl});
  assert.deepEqual(second.decision, {action: 'finish', claim: 'recovered'});
  assert.equal(calls.length, 2);
  for (const [i, {url, options}] of calls.entries()) {
    assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(options.headers.authorization, 'Bearer ' + key);
    assert.equal(options.redirect, 'error');
    assert.doesNotMatch(options.body, /fixture-only|private/);
    const body = JSON.parse(options.body);
    assert.equal(body.model, groqInfo.model);
    assert.equal(body.include_reasoning, false);
    assert.equal(body.response_format.json_schema.strict, true);
    assert.equal(body.response_format.json_schema.schema.additionalProperties, false);
    const context = JSON.parse(body.messages[1].content);
    assert.equal(context.remaining, 2 - i);
    assert.equal(context.observation.write, Boolean(i));
    assert.equal(context.history.length, i);
    assert.equal(context.memory.length, i);
    if (i) assert.equal(context.previous.result, 'applied');
  }
});

test('partial, mixed, unsupported or ambiguous model results never become decisions', async () => {
  for (const content of [
    '{"action":"finish","action":"restore-value","claim":"missing"}',
    '{"claim":"service-down","action":"start-proxy","score":1}',
    '{"action":"restart-api","claim":"incomplete"}', '{"claim":"uncertain"}',
    '{"claim":"invented","action":"finish"}', 'invalid'
  ]) {
    const reply = complete();
    reply.choices[0].message.content = content;
    const result = await request(reply);
    assert.equal(result.status, 'INVALID');
    assert.equal(result.decision, undefined);
    assert.deepEqual(result.usage, {input: 400, output: 100});
  }
  const reply = complete();
  assert.equal((await request({...reply, model: 'different'})).status, 'INVALID');
  assert.equal((await request({...reply, choices: [...reply.choices, ...reply.choices]})).status, 'INVALID');
  reply.choices[0].finish_reason = 'length';
  assert.equal((await request(reply)).status, 'INVALID');
  const abstention = await request(complete({action: 'finish', claim: 'uncertain'}));
  assert.equal(abstention.decision.claim, 'uncertain');
});

test('keyless mode, invalid public context and provider failures never trigger an implicit retry', async () => {
  let count = 0;
  const fetchImpl = async () => { count++; return new Response('private', {status: 429}); };
  const missing = await groqDecision(input, [], [], {fetchImpl});
  assert.deepEqual(missing, {status: 'UNAVAILABLE', model: groqInfo.model, called: false, usage: null});
  await assert.rejects(groqDecision({...input, objective: 'private'}, [], [], {key, fetchImpl}));
  await assert.rejects(groqDecision(input, [], [{similarity: 2}], {key, fetchImpl}));
  assert.equal(count, 0);
  const limited = await groqDecision(input, [], [], {key, fetchImpl});
  assert.deepEqual(limited, {status: 'RATE_LIMIT', model: groqInfo.model, called: true, usage: null});
  assert.equal(count, 1);
  const broken = await groqDecision(input, [], [], {key, fetchImpl: async () => {throw Error(key);}});
  assert.equal(broken.status, 'ERROR');
  assert.ok(!JSON.stringify(broken).includes(key));
});

test('abort during response read records timeout without a decision', async () => {
  const fetchImpl = async (_, {signal}) => ({
    ok: true, json: () => new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(complete()), 1000);
      signal.addEventListener('abort', () => {clearTimeout(timer); reject(signal.reason);}, {once: true});
    })
  });
  const result = await groqDecision(input, [], [], {key, fetchImpl, timeoutMs: 5});
  assert.equal(result.status, 'TIMEOUT');
  assert.equal(result.called, true);
  assert.equal(result.decision, undefined);
});
