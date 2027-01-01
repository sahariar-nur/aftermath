import test from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {setImmediate as tick} from 'node:timers/promises';
import {groqInfo} from './groq.mjs';
import {feed, createRequester} from './bridge.mjs';

const script = '{\nexit 0\n}\n';
const ok = {model: groqInfo.model, status: 'OK', called: true,
  decision: {action: 'restore-capacity', claim: 'write-blocked'}, usage: {input: 30, output: 20}};
const channel = () => ({stdin: new PassThrough(), stdout: new PassThrough()});

test('legacy dispatch writes only the script and immediately sends EOF', () => {
  const child = channel();
  const complete = feed(child, script);
  assert.equal(child.stdin.read().toString(), script);
  assert.equal(child.stdin.writableEnded, true);
  assert.equal(complete(), true);
});

test('fragmented requests coexist with evidence, preserving order and projecting only the response', async () => {
  const child = channel(), seen = [], replies = [], evidence = [];
  child.stdout.on('data', c => evidence.push(c.toString()));
  const complete = feed(child, script, async packet => {
    seen.push(packet.sequence);
    return {...ok, extra: 'private', decision: {...ok.decision, raw: 'private'}};
  });
  assert.equal(child.stdin.read().toString(), script);
  child.stdin.on('data', c => replies.push(c.toString()));
  child.stdout.write('AF_PHASE measuring\nMODEL_REQ');
  child.stdout.write('UEST {"sequence":1}\r\nTURN_RECORD {}\n');
  await tick();
  child.stdout.write('MODEL_REQUEST {"sequence":2}\n');
  await tick();
  assert.equal(complete(), true);
  assert.deepEqual(seen, [1,2]);
  assert.ok(evidence.join('').includes('TURN_RECORD {}'));
  assert.equal(replies.length, 2);
  replies.forEach((text, i) => {
    assert.match(text, /^[A-Za-z0-9+/]+={0,2}\n$/);
    assert.deepEqual(JSON.parse(Buffer.from(text, 'base64')), {sequence: i + 1, reply: ok});
  });
});

test('requester roundtrip supports multiple turns, explicit unavailability and closure', async () => {
  const child = channel();
  const unavailable = {model: groqInfo.model, called: false, status: 'UNAVAILABLE', usage: null};
  const complete = feed(child, script, async ({turn}) => turn === 1 ? ok : unavailable);
  child.stdin.read();
  const client = createRequester({input: child.stdin, output: child.stdout});
  assert.deepEqual(await client.ask({turn: 1}), ok);
  assert.deepEqual(await client.ask({turn: 2}), unavailable);
  client.close();
  await assert.rejects(client.ask({turn: 3}), /MODEL_BRIDGE_FAILED/);
  assert.equal(complete(), true);
});

test('host refuses malformed, duplicated and overlapping requests and discards callback errors', async () => {
  for (const [line, response] of [
    ['invalid', ok], ['{"sequence":2}', ok], ['{"sequence":1}\nMODEL_REQUEST {"sequence":1}', ok],
    ['{"sequence":1}', {...ok, decision: {action: 'private', claim: 'missing'}}],
    ['{"sequence":1}', null]
  ]) {
    const child = channel();
    const complete = feed(child, script, async () => {
      if (!response) throw Error('private');
      return response;
    });
    child.stdout.write('MODEL_REQUEST ' + line + '\n');
    await tick();
    assert.equal(complete(), false);
    assert.equal(child.stdin.read().toString(), script);
    assert.equal(child.stdin.writableEnded, true);
  }
});

test('requester rejects stale responses, malformed packets, EOF and silence', async () => {
  for (const reply of ['bad\n', Buffer.from(JSON.stringify({sequence: 2, reply: ok})).toString('base64') + '\n', null, '']) {
    const {stdin: input, stdout: output} = channel();
    const client = createRequester({input, output, timeoutMs: 20});
    const response = client.ask({turn: 1});
    if (reply === null) input.end();
    else if (reply) input.write(reply);
    await assert.rejects(response, /MODEL_BRIDGE_FAILED/);
    await assert.rejects(client.ask({turn: 1}), /MODEL_BRIDGE_FAILED/);
  }
});
