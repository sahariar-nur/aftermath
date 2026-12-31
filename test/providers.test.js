import test from 'node:test';
import assert from 'node:assert/strict';
import { callProviders, models } from '../dist/providers.js';

const keys = { groqKey: 'fake-primary', nvidiaKey: 'fake-secondary' };
const choice = (content, finish_reason = 'stop') => ({ finish_reason, message: { content } });
const reply = (text = 'OK', model = models.groq) => Response.json({ model, choices: [choice(text)] });
const secondary = () => reply('OK', models.nvidia);
const http = (status, after = '0') => new Response('private diagnostic', {
  status, headers: { 'Retry-After': after }
});

async function run(sequence, expected, config = {}) {
  const requests = [];
  const output = await callProviders('review', {
    ...keys, ...config,
    fetchImpl: async (url, init) => {
      const item = sequence[requests.length];
      requests.push({ url, ...init });
      if (item instanceof Error) throw item;
      return item;
    }
  });
  assert.equal(requests.length, sequence.length);
  assert.deepEqual(output.attempts, expected.map(([provider, status, code]) => ({
    provider, model: models[provider], status, ...(code ? { error: 'HTTP_' + code } : {})
  })));
  const [provider, status] = expected.at(-1);
  assert.deepEqual(output.result, status === 'PASS'
    ? { provider, model: models[provider], status, text: 'OK' } : undefined);
  return requests;
}

const primary = ['groq', 'PASS'];
const fallback = ['nvidia', 'PASS'];
const limited = ['groq', 'RATE_LIMIT', 429];
const invalid = ['groq', 'INVALID_RESPONSE'];

test('Groq success stops immediately and trims content', async () => {
  await run([reply(' OK ', models.groq)], [primary]);
});

test('missing keys skip network calls independently', async () => {
  const missing = ['groq', 'BLOCKED_MISSING_KEY'];
  await run([], [missing, ['nvidia', 'BLOCKED_MISSING_KEY']], { groqKey: ' ', nvidiaKey: undefined });
  await run([secondary()], [missing, fallback], { groqKey: undefined });
  await run([reply()], [primary], { nvidiaKey: undefined });
});

test('404 immediately switches endpoints and credentials, refusing redirects on both', async () => {
  const requests = await run([http(404), reply('OK', models.nvidia)], [
    ['groq', 'HTTP_ERROR', 404], fallback
  ]);
  assert.deepEqual(requests.map(r => r.url), [
    'https://api.groq.com/openai/v1/chat/completions',
    'https://integrate.api.nvidia.com/v1/chat/completions'
  ]);
  for (const [i, provider] of ['groq', 'nvidia'].entries()) {
    const request = requests[i];
    assert.equal(request.method, 'POST');
    assert.equal(request.redirect, 'error');
    assert.equal(request.headers.authorization, 'Bearer ' + keys[provider + 'Key']);
    const body = JSON.parse(request.body);
    assert.equal(body.model, models[provider]);
    assert.deepEqual(body.messages, [{ role: 'user', content: 'review' }]);
  }
});

test('429 retries once per provider and can recover', async () => {
  await run([http(429), reply()], [limited, primary]);
  const second = ['nvidia', 'RATE_LIMIT', 429];
  await run([http(429), http(429), http(429), http(429)], [limited, limited, second, second]);
});

test('long or malformed Retry-After skips retry', async () => {
  for (const after of ['3', 'invalid', 'Thu, 01 Jan 2099 00:00:00 GMT']) {
    await run([http(429, after), secondary()], [limited, fallback]);
  }
});

test('timeout retries with a fresh signal, then fails over on HTTP 408', async () => {
  const requests = await run([new DOMException('private diagnostic', 'TimeoutError'), http(408), secondary()],
    [['groq', 'TIMEOUT'], ['groq', 'TIMEOUT', 408], fallback]);
  assert.ok(requests[0].signal instanceof AbortSignal);
  assert.notEqual(requests[0].signal, requests[1].signal);
});

test('transport errors omit diagnostics and credentials from all attempts', async () => {
  await run(Object.values(keys).map(key => new Error('private diagnostic ' + key)),
    [['groq', 'UNAVAILABLE'], ['nvidia', 'UNAVAILABLE']]);
});

test('both providers reject incomplete, ambiguous, empty or mismatched completions', async () => {
  for (const bad of [
    () => new Response('{'),
    () => Response.json({}), () => Response.json({ choices: [choice('OK')] }),
    () => Response.json({ choices: [choice('OK', 'length')] }),
    () => Response.json({ choices: [choice('OK'), choice('OK')] }),
    () => reply('   '), () => reply(7), () => reply('OK', 'unexpected')
  ]) {
    await run([bad(), bad()], [invalid, ['nvidia', 'INVALID_RESPONSE']]);
  }
});

test('strict validation applies to both providers and permits a valid fallback', async () => {
  const seen = [];
  const validate = text => {
    seen.push(text);
    return text === 'OK';
  };
  await run([reply('OK extra'), secondary()], [invalid, fallback], { validate });
  await run([reply('bad'), reply('also bad', models.nvidia)], [invalid, ['nvidia', 'INVALID_RESPONSE']], { validate });
  assert.deepEqual(seen, ['OK extra', 'OK', 'bad', 'also bad']);
});
