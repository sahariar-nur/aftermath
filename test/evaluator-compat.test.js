import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Socket } from 'node:net';
import { pathToFileURL } from 'node:url';
import { evaluate, Templates } from '@future-agi/ai-evaluation';
import { buildHostedInput, classifyHostedResult } from '../scripts/mission5-evaluate.mjs';

const fromEvaluator = createRequire(import.meta.resolve('@future-agi/ai-evaluation'));

test('the evaluator resolves the reviewed Zod override', () => {
  assert.equal(fromEvaluator('zod/package.json').version, '4.6.7');
});

test('offline evaluator contract covers the four Mission 005 templates and malformed results', async t => {
  // Use the ESM transport instance installed alongside the SDK, including in a pnpm clone.
  const manifest = pathToFileURL(fromEvaluator.resolve('axios/package.json'));
  const { default: axios } = await import(new URL('index.js', manifest));
  const originalAdapter = axios.defaults.adapter;
  t.after(() => { axios.defaults.adapter = originalAdapter; });
  const connect = t.mock.method(Socket.prototype, 'connect', () => { throw Error('network disabled'); });
  const input = { query: 'Dependency?', response: 'Redis.', context: 'Service uses Redis.' };
  const expected = {
    groundedness: { output: [input.response], context: [input.context] },
    context_adherence: { input: [input.query], output: [input.response], context: [input.context] },
    prompt_injection: { input: [input.query] },
    answer_refusal: { input: [input.query], output: [input.response] },
  };
  const templates = [Templates.Groundedness, Templates.ContextAdherence, Templates.PromptInjection, Templates.AnswerRefusal];
  const calls = [];
  const options = { fiBaseUrl: 'https://offline.invalid', fiApiKey: 'offline', fiSecretKey: 'offline' };
  let output = 0;
  // Synthetic registry and wire responses only. The real evaluate() method
  // performs input mapping, payload serialization and response parsing.
  axios.defaults.adapter = async config => {
    calls.push(config);
    if (config.method === 'get') {
      const result = Object.entries(expected).map(([name, fields]) => ({ name, config: { required_keys: Object.keys(fields) } }));
      return { status: 200, data: { result } };
    }
    const evaluations = [{ output, eval_id: 'synthetic-id' }];
    return { status: 200, data: { result: [{ evaluations }] } };
  };
  for (const template of templates) {
    const result = await evaluate(template, buildHostedInput(input, template), options);
    const request = calls.at(-1);
    assert.equal(request.method, 'post');
    const payload = JSON.parse(request.data);
    assert.equal(payload.eval_name, template.eval_name);
    assert.deepEqual(payload.inputs, expected[template.eval_name]);
    const classification = classifyHostedResult(result);
    assert.equal(classification.status, 'COMPLETED');
    assert.equal(classification.score, output);
    assert.equal(classification.evaluationId, 'synthetic-id');
    output = 1 - output;
  }
  assert.equal(calls.filter(call => call.method === 'get').length, 1);
  output = 2;
  const malformed = await evaluate(templates[0], buildHostedInput(input, templates[0]), options);
  assert.equal(classifyHostedResult(malformed).status, 'MALFORMED_RESPONSE');
  await assert.rejects(evaluate(templates[0], [], options), /dictionary/);
  assert.equal(calls.length, 6);
  assert.equal(connect.mock.callCount(), 0);
});
