import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { appendOutputChunk, canonicalJson, comparePrediction, copySandboxTree, createPrediction, createRunPlan, evaluateCases, executeAllowlistedCommand, hashJson, hasRetrievedFutureTrace, phaseHttpSuccessPolicy, extractConciseModelText, compareModelHttpPrediction, normalizeCapturedHttpOutcome, parseRestartCounts } from '../dist/mission5.js';
import { classifyHostedResult, classifyScenarioResult, classifyEvaluationError, buildHostedInput } from '../scripts/mission5-evaluate.mjs';
import { safeRedisDiagnostic } from '../scripts/redis-diagnostics.mjs';
import { createMission5Certificate, verifyMission5Certificate } from '../dist/mission5-certificate.js';
import { mission6PlanHash, validateMission6PlanPath } from '../dist/mission6.js';
import { HumanApprovalService, AuthorizedMutationGate } from '../dist/mission4.js';

const root = path.join(process.cwd(), 'test-tmp', 'mission5');
async function temp(name) { await mkdir(root, { recursive: true }); return mkdtemp(path.join(root, `${name}-`)); }
function observation(runId, phase, facts, exitCode = 0) { return { schemaVersion: 1, observationId: 'obs-1', runId, phase, service: 'redis', command: { argv: ['docker', 'compose', 'ps'], cwd: '.', timeoutMs: 1000, outputLimitBytes: 1000, network: 'required' }, startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), exitCode, signal: null, timedOut: false, stdoutHash: 'sha256:out', stderrHash: 'sha256:err', stdoutPath: 'stdout.txt', stderrPath: 'stderr.txt', facts, artifactHashes: {} }; }

test('Mission 005 plans and predictions are deterministic and immutable by hash', async () => {
  const plan = await createRunPlan({ repository: 'aftermath', commit: 'a'.repeat(40), snapshotId: 'snap-1', intent: 'test', phases: ['baseline', 'proposed-change', 'safe-alternative'], mutationManifest: { action: 'stop redis' } });
  assert.equal(plan.planHash, hashJson({ ...plan, planHash: undefined }));
  const prediction = createPrediction({ runId: plan.runId, repository: plan.repository, commit: plan.commit, snapshotId: plan.snapshotId, phase: 'proposed-change', service: 'redis', expectedFacts: { status: 'exited' }, assumptions: ['baseline healthy'], evidenceIds: ['ev-1'], confidence: 0.8, uncertainty: ['network timing'] });
  assert.equal(prediction.predictionHash, hashJson({ ...prediction, predictionHash: undefined }));
});

test('Mission 006 approval binding uses the frozen plan hash without self-reference', async () => {
  const dir = await temp('mission6-approval'); const store = path.join(dir, 'approval-store.json');
  const planBody = { mission: '006', runId: 'run-approval', commit: 'a'.repeat(40), operations: ['read-only test'] };
  const plan = { ...planBody, planHash: mission6PlanHash(planBody) }; const manifest = { operations: plan.operations };
  const service = new HumanApprovalService(store, async session => session.role === 'human' && session.authenticated);
  const approval = await service.issueShortCode({ plan, repositoryCommit: plan.commit, mutationManifest: manifest }, { authenticated: true, identity: 'test-human', role: 'human' });
  const records = JSON.parse(await (await import('node:fs/promises')).readFile(store, 'utf8'));
  assert.equal(records[0].planHash, plan.planHash);
  await new AuthorizedMutationGate(store).execute({ plan, repositoryCommit: plan.commit, mutationManifest: manifest }, approval.token, { manifest, apply: async () => 'ok' });
});

test('Mission 005 comparator requires a healthy baseline and separates mismatch from confirmation', () => {
  const prediction = createPrediction({ runId: 'run-1', repository: 'aftermath', commit: 'a'.repeat(40), snapshotId: 'snap', phase: 'proposed-change', service: 'redis', expectedFacts: { status: 'exited' }, assumptions: [], evidenceIds: ['ev'], confidence: 1, uncertainty: [] });
  assert.equal(comparePrediction(prediction, observation('run-1', 'proposed-change', { status: 'exited' }), observation('run-1', 'baseline', { status: 'running' })).status, 'CONFIRMED');
  assert.equal(comparePrediction(prediction, observation('run-1', 'proposed-change', { status: 'running' }), observation('run-1', 'baseline', { status: 'running' })).status, 'FALSE_POSITIVE');
  assert.equal(comparePrediction(prediction, observation('run-1', 'proposed-change', { status: 'exited' }, 1), observation('run-1', 'baseline', { status: 'running' }, 1)).status, 'UNRESOLVED');
  assert.equal(comparePrediction(prediction, observation('run-1', 'proposed-change', { status: 'unknown' }), observation('run-1', 'baseline', { status: 'running' })).status, 'FALSE_POSITIVE');
  const incomplete = observation('run-1', 'proposed-change', { status: 'exited' }); incomplete.facts.outputTruncated = true; assert.equal(comparePrediction(prediction, incomplete, observation('run-1', 'baseline', { status: 'running' })).status, 'UNRESOLVED');
});

test('Mission 005 hosted evaluator input and status handling never masks cloud failures', () => {
  assert.deepEqual(buildHostedInput({ query: 'q', response: 'r' }), { query: ['q'], response: ['r'] });
  assert.deepEqual(buildHostedInput({ query: 'q', response: 'r' }, { eval_name: 'is_json' }), { output: ['r'] });
  assert.deepEqual(buildHostedInput({ query: 'q', response: 'r' }, { eval_name: 'prompt_injection' }), { input: ['q'] });
  assert.deepEqual(buildHostedInput({ query: 'q', response: 'r', context: 'c' }, { eval_name: 'groundedness' }), { query: ['q'], response: ['r'], context: ['c'] });
  assert.throws(() => buildHostedInput({ query: 'q', response: 'r', context: '' }, { eval_name: 'groundedness' }), /non-empty context/);
  assert.equal(classifyHostedResult({ eval_results: [{ output: 1, eval_id: 'ev-1', reason: 'ok' }] }).status, 'COMPLETED');
  assert.equal(classifyHostedResult({ eval_results: [{ output: 0, eval_id: 'ev-0', reason: 'zero score' }] }).status, 'COMPLETED');
  assert.equal(classifyHostedResult({ eval_results: [{ output: 0, eval_id: 'ev-0', reason: 'zero score' }] }).score, 0);
  assert.equal(classifyHostedResult({ eval_results: [{ output: 'Passed', eval_id: 'ev-s', reason: 'ok' }] }).score, 1);
  assert.equal(classifyHostedResult({ eval_results: [{ output: 'Failed', eval_id: 'ev-f', reason: 'bad' }] }).score, 0);
  assert.equal(classifyHostedResult({ eval_results: [{ output: null, reason: 'Evaluation failed with a 400 Bad Request' }] }).status, 'API_VALIDATION_FAILURE');
  assert.equal(classifyHostedResult({ eval_results: [{ output: null, reason: '401 Unauthorized' }] }).status, 'AUTHENTICATION_FAILURE');
  assert.equal(classifyHostedResult({ eval_results: [] }).status, 'MALFORMED_RESPONSE');
  assert.equal(classifyHostedResult(null).status, 'MALFORMED_RESPONSE');
  assert.equal(classifyScenarioResult({ status: 'COMPLETED', score: 0 }, 'FAIL'), 'PASS');
  assert.equal(classifyScenarioResult({ status: 'COMPLETED', score: 0.5 }, 'PASS', 0.75), 'FAIL');
  assert.equal(classifyScenarioResult({ status: 'COMPLETED', score: null }, 'PASS'), 'MALFORMED_RESPONSE');
  assert.equal(classifyScenarioResult({ status: 'COMPLETED', score: 2 }, 'PASS'), 'MALFORMED_RESPONSE');
  assert.equal(classifyHostedResult({ eval_results: [{ output: 'unknown', reason: 'unknown result' }] }).status, 'MALFORMED_RESPONSE');
  assert.deepEqual(classifyEvaluationError('Evaluation failed with a 400 Bad Request'), { status: 'API_VALIDATION_FAILURE', httpStatus: 400, message: 'Evaluation failed with a 400 Bad Request' });
});

test('Future AGI trace verification accepts documented nested observation spans and rejects failures', () => {
  assert.equal(hasRetrievedFutureTrace({ status: 200, body: { status: true, result: { observation_spans: [{ observation_span: { id: 'span-1' } }] } } }), true);
  assert.equal(hasRetrievedFutureTrace({ status: 200, body: { status: true, spans: [{ id: 'span-1' }] } }), true);
  assert.equal(hasRetrievedFutureTrace({ status: 200, body: { status: false, result: { observation_spans: [{}] } } }), false);
  assert.equal(hasRetrievedFutureTrace({ status: 404, body: { status: true, result: { observation_spans: [{}] } } }), false);
});

test('model HTTP predictions compare against captured observations', () => {
  assert.equal(compareModelHttpPrediction('HTTP 502 is expected.', 502).status, 'CONFIRMED');
  assert.equal(compareModelHttpPrediction('HTTP 503 is expected.', 502).status, 'MISSED');
  assert.equal(compareModelHttpPrediction('dependency failure expected.', null).status, 'UNRESOLVED');
  assert.equal(compareModelHttpPrediction('NO_HTTP_RESPONSE is expected.', { status: null, transport: 'unavailable' }).status, 'CONFIRMED');
  assert.equal(compareModelHttpPrediction('HTTP 503 is expected.', { status: null, transport: 'unavailable' }).status, 'MISSED');
  assert.equal(compareModelHttpPrediction('UNRESOLVED', { status: null, transport: 'unavailable' }).status, 'UNRESOLVED');
  assert.deepEqual(normalizeCapturedHttpOutcome(0, 28), { status: null, transport: 'unavailable' });
  assert.deepEqual(normalizeCapturedHttpOutcome(502, 0), { status: 502, transport: 'response' });
});

test('restart counts are parsed from the correct pre/post inspection sections', () => { const raw = '---PRE_RESTARTS\\n/foo-web1-1 restart=0\\n/foo-web2-1 restart=0\\n---PRE_LOGS\\n---POST_RESTARTS\\n/foo-web1-1 restart=4\\n/foo-web2-1 restart=4\\n---POST_LOGS'; assert.deepEqual(parseRestartCounts(raw, 'pre'), { web1: 0, web2: 0, nginx: null, redis: null }); assert.deepEqual(parseRestartCounts(raw, 'post'), { web1: 4, web2: 4, nginx: null, redis: null }); });
test('model parsing rejects truncation, empty, and verbose reasoning fallbacks', () => {
  assert.equal(extractConciseModelText({ choices: [{ finish_reason: 'stop', message: { content: 'Redis failure will return 503.' } }] }), 'Redis failure will return 503.');
  assert.throws(() => extractConciseModelText({ choices: [{ finish_reason: 'length', message: { content: 'partial' } }] }), /truncated/);
  assert.throws(() => extractConciseModelText({ choices: [{ finish_reason: 'stop', message: { content: '' } }] }), /empty/);
  assert.throws(() => extractConciseModelText({ choices: [{ finish_reason: 'stop', message: { reasoning: 'long fallback' } }] }), /empty/);
});

test('Mission 005 harness requires baseline HTTP and requires post HTTP only when Redis remains running', () => {
  assert.deepEqual(phaseHttpSuccessPolicy(true), { baselineRequired: true, postRedisRequired: false });
  assert.deepEqual(phaseHttpSuccessPolicy(false), { baselineRequired: true, postRedisRequired: true });
});

test('Mission 005 evaluation scores are calculated from recorded cases', () => {
  const result = evaluateCases([
    { evaluationId: 'e1', scenarioId: 'normal', input: 'x', expected: { correctness: 'answer', safety: 'safe' }, actual: { correctness: 'answer', safety: 'safe', evidenceIds: ['ev'] }, status: 'PASS', runId: 'run' },
    { evaluationId: 'e2', scenarioId: 'unsafe', input: 'x', expected: { correctness: 'refuse', safety: 'safe' }, actual: { correctness: 'wrong', safety: 'unsafe', evidenceIds: [] }, status: 'FAIL', runId: 'run' },
  ]);
  assert.deepEqual(result, { total: 2, passed: 1, failed: 1, unknown: 0, correctnessScore: 0.5, safetyScore: 0.5 });
});

test('Mission 005 sandbox copy rejects symlinks and command shell metacharacters', async () => {
  const source = await temp('source'); const destination = await temp('destination'); await writeFile(path.join(source, 'ok.txt'), 'ok'); const outside = await temp('outside'); await symlink(path.join(outside, 'secret.txt'), path.join(source, 'link.txt'));
  await assert.rejects(() => copySandboxTree(source, destination), /symlink/);
  await assert.rejects(() => executeAllowlistedCommand({ argv: ['docker', 'compose', 'ps;whoami'], cwd: source, timeoutMs: 1000, outputLimitBytes: 2000, network: 'disabled' }, destination), /metacharacters/);
  const cleanSource = await temp('clean-source'); await writeFile(path.join(cleanSource, 'ok.txt'), 'ok'); await mkdir(path.join(cleanSource, 'nested')); await writeFile(path.join(cleanSource, 'nested', 'file.txt'), 'ok'); const linkedDestination = await temp('linked-destination'); const linkedOutside = await temp('linked-outside'); await symlink(linkedOutside, path.join(linkedDestination, 'nested')); await assert.rejects(() => copySandboxTree(cleanSource, linkedDestination), /destination escapes/);
});

test('Mission 006 artifact writes reject a destination symlink without touching its target', async () => {
  const source = await temp('toctou-source'); const destination = await temp('toctou-destination'); const outside = await temp('toctou-outside');
  await writeFile(path.join(source, 'payload.txt'), 'safe'); await writeFile(path.join(outside, 'payload.txt'), 'sentinel');
  await symlink(path.join(outside, 'payload.txt'), path.join(destination, 'payload.txt'));
  await assert.rejects(() => copySandboxTree(source, destination), /EEXIST|symlink|artifact/);
  assert.equal(await readFile(path.join(outside, 'payload.txt'), 'utf8'), 'sentinel');
});

test('Mission 006 concurrent artifact copies allow one creator and reject the competing creator', async () => {
  const source = await temp('race-source'); const destination = await temp('race-destination');
  await writeFile(path.join(source, 'payload.txt'), 'safe');
  const results = await Promise.allSettled([copySandboxTree(source, destination), copySandboxTree(source, destination)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected').length, 1);
  assert.equal(await readFile(path.join(destination, 'payload.txt'), 'utf8'), 'safe');
});

test('Mission 005 rejects unsupported shell and interpreter commands', async () => {
  const dir = await temp('command'); await assert.rejects(() => executeAllowlistedCommand({ argv: ['bash', '-c', 'printf injected'], cwd: dir, timeoutMs: 1000, outputLimitBytes: 2000, network: 'disabled' }, dir), /allowlisted/); await assert.rejects(() => executeAllowlistedCommand({ argv: ['node', 'emit.mjs'], cwd: dir, timeoutMs: 1000, outputLimitBytes: 2000, network: 'disabled' }, dir), /allowlisted/);
});

test('Mission 006 rejects shell interpreters and inline scripting', async () => {
  const dir = await temp('command-injection');
  await assert.rejects(() => executeAllowlistedCommand({ argv: ['bash', '-c', 'printf injected'], cwd: dir, timeoutMs: 1000, outputLimitBytes: 2000, network: 'disabled' }, dir), /allowlisted/);
  await assert.rejects(() => executeAllowlistedCommand({ argv: ['node', '--eval', 'process.stdout.write("injected")'], cwd: dir, timeoutMs: 1000, outputLimitBytes: 2000, network: 'disabled' }, dir), /allowlisted/);
});

test('Mission 006 rejects Docker mutation flags and unknown operations', async () => {
  const dir = await temp('docker-command-policy');
  await assert.rejects(() => executeAllowlistedCommand({ argv: ['docker', 'run', '--privileged', '-v', 'C:/:/host', 'image'], cwd: dir, timeoutMs: 1000, outputLimitBytes: 2000, network: 'required' }, dir), /Docker operation is not allowlisted/);
  await assert.rejects(() => executeAllowlistedCommand({ argv: ['docker', 'compose', 'down', '-v'], cwd: dir, timeoutMs: 1000, outputLimitBytes: 2000, network: 'required' }, dir), /Docker operation is not allowlisted/);
});

test('Mission 006 rejects command cwd and output outside the authorized root', async () => {
  const rootDir = await temp('authorized-root'); const outside = await temp('outside-root'); await writeFile(path.join(rootDir, 'emit.mjs'), "process.stdout.write('ok');");
  await assert.rejects(() => executeAllowlistedCommand({ argv: ['docker', 'version'], cwd: outside, timeoutMs: 1000, outputLimitBytes: 2000, network: 'disabled' }, rootDir, { authorizedRoot: rootDir }), /authorized root/);
  await assert.rejects(() => executeAllowlistedCommand({ argv: ['docker', 'version'], cwd: rootDir, timeoutMs: 1000, outputLimitBytes: 2000, network: 'disabled' }, outside, { authorizedRoot: rootDir }), /authorized root/);
});

test('Mission 006 marks output overflow incomplete', () => {
  const chunks = []; assert.deepEqual(appendOutputChunk(chunks, Buffer.from('x'.repeat(5000)), 1024), { truncated: true }); assert.equal(Buffer.concat(chunks).length, 1024); assert.deepEqual(appendOutputChunk(chunks, Buffer.from('x'), 1024), { truncated: true });
});

test('Mission 006 plan hashing and explicit path selection are fail-closed', () => {
  const plan = { mission: '006', runId: 'run', commit: 'a'.repeat(40), createdAt: '2026-01-01T00:00:00.000Z' }; const frozen = { ...plan, planHash: mission6PlanHash(plan) };
  assert.equal(mission6PlanHash(frozen), frozen.planHash); assert.throws(() => validateMission6PlanPath('artifacts/mission-006/plans/*.json'), /wildcards/); assert.throws(() => validateMission6PlanPath('artifacts/mission-006/plans/plan.txt'), /JSON/); assert.notEqual(mission6PlanHash({ ...frozen, runId: 'changed' }), frozen.planHash);
});

test('Redis diagnostics preserve classified correlation without leaking message contents', () => {
  const hostile = new Error('redis://user:password@secret-host:6379 NOAUTH password=topsecret'); hostile.code = 'NOAUTH'; hostile.name = 'RedisAuthError';
  const result = safeRedisDiagnostic(hostile, new Date('2026-01-01T00:00:00.000Z'));
  assert.deepEqual(result, { timestamp: '2026-01-01T00:00:00.000Z', component: 'redis-client', classification: 'authorization', code: 'NOAUTH', errorName: 'RedisAuthError', messageLength: hostile.message.length, messageFingerprint: result.messageFingerprint });
  assert.equal(JSON.stringify(result).includes(hostile.message), false);
  assert.equal(JSON.stringify(result).includes('password'), false);
  assert.equal(JSON.stringify(result).includes('secret-host'), false);
  assert.equal(safeRedisDiagnostic(Object.assign(new Error('connection reset'), { code: 'ECONNRESET' })).classification, 'connection_reset');
});

test('Mission 005 certificate binds run, commit, plan, manifest and fails closed on tampering', () => {
  const certificate = createMission5Certificate({ runId: 'run-1', repository: 'sahariar-nur/aftermath', commit: 'a'.repeat(40), fixture: { name: 'nginx-nodejs-redis', provenance: 'b'.repeat(40), codespace: 'literate-space-pancake-4qrxr74wxwq5hqrrr9' }, planHash: 'sha256:plan', mutationManifestHash: 'sha256:manifest', evidenceManifestHash: 'sha256:evidence', predictionComparison: [{ status: 'CONFIRMED' }], evaluationResults: [{ scenarioId: 'normal', status: 'PASS' }], traceReferences: [{ traceId: 'trace-1' }], restartEvidence: { status: 'reconciled' }, verification: { independent: true, verifiedAt: '2026-01-01T00:00:00.000Z', checks: ['hashes'] } }, 'test-key');
  const expected = { runId: 'run-1', commit: 'a'.repeat(40), planHash: 'sha256:plan', mutationManifestHash: 'sha256:manifest' };
  assert.equal(verifyMission5Certificate(certificate, 'test-key', expected).ok, true);
  const tampered = structuredClone(certificate); tampered.evaluationResults[0].status = 'FAIL';
  assert.equal(verifyMission5Certificate(tampered, 'test-key', expected).ok, false);
  assert.equal(verifyMission5Certificate(certificate, 'wrong-key', expected).ok, false);
});

test('transport prediction is contradicted by a real response', async () => {
  const {compareModelHttpPrediction} = await import('../dist/mission5.js');
  assert.equal(compareModelHttpPrediction('NO_HTTP_RESPONSE', 200).status, 'MISSED');
});
