import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { compareModelHttpPrediction, normalizeCapturedHttpOutcome, sha256 } from '../dist/mission5.js';
import { readRegular } from '../dist/storage.js';

const runId = '0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0';
const root = 'evidence/mission5/gate/' + runId + '/';
async function load(name, digest) {
  const bytes = await readRegular(root + name + '.json');
  assert.equal(sha256(bytes), 'sha256:' + digest, name + ' differs from retained bytes');
  return JSON.parse(bytes.toString('utf8'));
}
const model = await load('model-prediction', 'f85fd9e2ec8e66b52b9b6d913a9a84680fd1c864bb71a785629c0aa4b58d97f8');
const comparison = await load('comparison', 'b2e01584e9e9e1f1311cc5976a28c35e12f80126eca9504636fbec18fae087db');
const tools = await load('tool-results', '7900cc8d1bfb5d1fbe52ccbafa808aa17b9b6c7db70cedf6b7c5d283743b867a');
for (const item of [model, comparison, tools]) assert.equal(item.runId, runId);
const source = tools.toolResults.evidence.output;
assert.equal(sha256(source.snippetRedacted.slice(0, 1200)), source.snippetHash);
assert.equal(model.text, '200');
const results = {};
for (const [phase, digest] of Object.entries({
  baseline: '213b2c90ac15e3ffe1a5dd2cfc78e5b1dc0a8d95548abdf4e97259fa61eee51f',
  'proposed-change': 'de9158d4be7ec3cbfebddbd5a5a1326c8d8cb6a327ee16326c6e969eead38f27',
  'safe-alternative': '6e3713a44c1d4a927eac118ac989b20fb6ee66c95d076e7911fa9634441cf8dd',
})) {
  const raw = await load(phase + '/remote-output', digest);
  assert.equal(raw.phase, phase);
  assert.equal(sha256(raw.stdout), raw.stdoutHash);
  assert.equal(sha256(raw.stderr), raw.stderrHash);
  const codes = [...raw.stdout.matchAll(/^HTTP_STATUS=(\d{3})\s*$/gm)];
  assert.equal(codes.length, 2);
  assert.equal(codes[0][1], '200');
  const exit = Number(raw.stdout.match(/^EXIT_CODES .*\bposthttp=(\d+)\b/m)?.[1]);
  assert.ok(Number.isInteger(exit));
  const outcome = normalizeCapturedHttpOutcome(Number(codes[1][1]), exit);
  const classify = token => compareModelHttpPrediction(token, outcome).status;
  if (phase === 'proposed-change') {
    assert.equal(exit, 28);
    assert.equal(codes[1][1], '000');
    assert.match(raw.stderr, /timed out after 10002 milliseconds with 0 bytes received/);
    assert.equal(classify(model.text), comparison.modelComparison.status);
    assert.equal(classify(model.text), 'MISSED');
    assert.equal(classify('NO_HTTP_RESPONSE'), 'CONFIRMED');
    assert.equal(classify('UNRESOLVED'), 'UNRESOLVED');
  } else {
    assert.equal(exit, 0);
    assert.equal(classify('NO_HTTP_RESPONSE'), 'MISSED');
    assert.equal(classify('TRANSPORT_UNAVAILABLE'), 'MISSED');
    assert.equal(classify('UNRESOLVED'), 'UNRESOLVED');
    assert.equal(outcome.status, phase === 'baseline' ? 502 : 200);
  }
  results[phase] = { exit, ...outcome, numeric200: classify('200'),
    noResponse: classify('NO_HTTP_RESPONSE'), abstain: classify('UNRESOLVED') };
}
console.log(JSON.stringify({ replay: randomUUID(), at: new Date().toISOString(), runId, results }));
