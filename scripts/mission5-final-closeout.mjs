import { authorizedCodespace } from '../dist/mission6.js';
import { randomUUID } from 'node:crypto';
import { execFile as execFileCallback } from 'node:child_process';
import { mkdir, open, readdir, readFile, writeFile } from 'node:fs/promises';
import { rmSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { promisify } from 'node:util';
import { Client as FutureAGIClient } from '@future-agi/sdk';
import { loadProjectEnv } from './project-env.mjs';
import { HumanApprovalService, AuthorizedMutationGate, canonicalize } from '../dist/mission4.js';
import { sha256 } from '../dist/mission5.js';

const execFile = promisify(execFileCallback);
const root = path.resolve(process.cwd());
const runId = randomUUID();
const traceId = 'a7c32e53ee7840a883c5d8619f948bb1';
const projectName = 'aftermath-mission-005';
const legacyProjectId = '81bf0ff2-b913-4a4e-8c16-c95d09baf3c0';
const codespace = authorizedCodespace();
const expectedCodespaceRepository = 'github/codespaces-blank';
const normalizeId = value => String(value || '').replaceAll('-', '').toLowerCase();
const gh = path.join(root, 'tools', 'gh', 'bin', 'gh.exe');
const out = path.join(root, 'evidence', 'mission5', 'closeout', runId);
const closeoutRoot = path.join(root, 'evidence', 'mission5', 'closeout');
const lockPath = path.join(closeoutRoot, '.mission5-closeout.lock');
const store = path.join(out, 'approval-store.json');
const save = async (file, value) => { await writeFile(path.join(out, file), JSON.stringify(value, null, 2), { mode: 0o600 }); };
const ghJson = async args => JSON.parse((await execFile(gh, args, { cwd: root, windowsHide: true })).stdout);
const { env } = await loadProjectEnv();
if (!env.FI_API_KEY || !env.FI_SECRET_KEY) throw new Error('Future AGI credentials are missing');
await mkdir(closeoutRoot, { recursive: true });
const existingCloseouts = await readdir(closeoutRoot, { withFileTypes: true });
const priorFailedRuns = [];
for (const entry of existingCloseouts) {
  if (!entry.isDirectory() || entry.name === runId || !/^[0-9a-f-]{36}$/i.test(entry.name)) continue;
  let rawPending;
  try {
    rawPending = await readFile(path.join(closeoutRoot, entry.name, 'approval', 'pending-session.json'), 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') continue;
    throw new Error('could not inspect an existing closeout approval session; refusing to create a second challenge');
  }
  let pending;
  try { pending = JSON.parse(rawPending); } catch { throw new Error('malformed existing closeout approval session; refusing to create a second challenge'); }
  if (pending.status === 'PENDING_HUMAN_INPUT' || pending.status === 'SHORT_CODE_PENDING_HUMAN_INPUT') throw new Error('an existing closeout approval session exists; refusing to create a second challenge');
  if (pending.status === 'APPROVED_EXECUTED') throw new Error('an existing closeout has already completed; refusing to create a second challenge');
  if (pending.status === 'APPROVED_EXECUTION_FAILED') priorFailedRuns.push(entry.name);
}
try { const handle = await open(lockPath, 'wx'); await handle.writeFile(JSON.stringify({ pid: process.pid, runId, startedAt: new Date().toISOString() })); await handle.close(); } catch { throw new Error('another Mission 005 closeout process owns the lock; refusing duplicate execution'); }
process.on('exit', () => { try { rmSync(lockPath, { force: true }); } catch {} });
const client = new FutureAGIClient({ apiKey: env.FI_API_KEY, secretKey: env.FI_SECRET_KEY, baseUrl: env.FI_BASE_URL || 'https://api.futureagi.com' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const getTraceWithBoundedRetry = async projectId => {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try { return await client.request('GET', `/tracer/trace/${traceId}/?project_id=${projectId}`, { unwrap: null }); }
    catch (error) { lastError = error; if (attempt === 0) await sleep(750); }
  }
  throw lastError;
};
const projectList = await client.request('GET', `/tracer/project/?name=${encodeURIComponent(projectName)}`, { unwrap: null });
const projects = projectList?.result?.projects || [];
if (projects.length > 1) throw new Error('multiple canonical Mission 005 projects exist; refusing to guess');
const existingTraceResponse = await client.request('GET', `/tracer/trace/${traceId}/?project_id=${legacyProjectId}`, { unwrap: null });
const existingTrace = existingTraceResponse?.result?.trace;
if (!existingTrace || normalizeId(existingTrace.id) !== normalizeId(traceId) || existingTrace.project !== legacyProjectId) throw new Error('existing trace identity or legacy project binding failed verification');
const writableFields = ['project_version', 'name', 'metadata', 'input', 'output', 'error', 'session', 'external_id', 'tags'];
const preserved = Object.fromEntries(writableFields.filter(field => Object.hasOwn(existingTrace, field)).map(field => [field, existingTrace[field]]));
const assertCodespaceIdentity = (space, expectedRepository = expectedCodespaceRepository) => { if (!space || space.name !== codespace || space.owner !== 'sahariar-nur' || space.repository !== expectedRepository) throw new Error('authorized Codespace identity mismatch'); };
const initialCodespace = await ghJson(['codespace', 'view', '-c', codespace, '--json', 'name,repository,state,owner,lastUsedAt']);
assertCodespaceIdentity(initialCodespace);
const authorizedCodespaceRepository = initialCodespace.repository;
const plan = {
  schemaVersion: 1,
  runId,
  repository: 'sahariar-nur/aftermath',
  commit: (await execFile('git', ['rev-parse', 'HEAD'], { cwd: root, windowsHide: true })).stdout.trim(),
  sourceRunId: '0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0',
  recoveryOfRuns: priorFailedRuns,
  projectName,
  traceId,
  legacyProjectId,
  existingProjectCount: projects.length,
  existingTraceWritableFieldsHash: sha256(canonicalize(preserved)),
  codespace,
  initialCodespace: { name: initialCodespace.name, owner: initialCodespace.owner, repository: authorizedCodespaceRepository, state: initialCodespace.state },
  operations: [
    { method: 'GET', path: '/tracer/project/', query: { name: projectName }, purpose: 'recheck exact project uniqueness' },
    { method: 'POST', path: '/tracer/project/', conditional: 'only when exact project list is empty', body: { model_type: 'GenerativeLLM', name: projectName, trace_type: 'observe' } },
    { method: 'PUT', path: `/tracer/trace/${traceId}/`, body: { project: '<UUID returned by the approved create-or-existing resolution>', preservedFields: writableFields } },
    { method: 'GET', path: `/tracer/trace/${traceId}/?project_id=<resolved UUID>`, purpose: 'independent same-trace and span verification' },
    { method: 'GET', target: codespace, purpose: 'verify exact Codespace identity and state' },
    { method: 'stop', target: codespace, conditional: 'only when state is Available; never delete' },
    { method: 'GET', target: codespace, purpose: 'verify exact Codespace is Shutdown' }
  ],
  recovery: { projectCreate: 'on timeout, list exact project name before any retry; never blindly repeat POST', otherOperations: 'bounded single retry only for transient GET/PUT/stop errors', failClosedOn: ['auth', 'authorization', 'schema', 'identity', 'trace mismatch', 'multiple projects', 'non-Shutdown final Codespace state'] }
};
const mutationManifest = { schemaVersion: 1, scope: 'Mission 005 closeout recovery only', runId, recoveryOfRuns: priorFailedRuns, projectName, traceId, codespace, codespaceRepository: authorizedCodespaceRepository, allowedExternalMutations: ['POST /tracer/project/ conditional create only if exact project list is empty', `PUT /tracer/trace/${traceId}/ project-only reassignment preserving writable fields`, `gh codespace stop -c ${codespace} only when Available`], noSandboxRerun: true, noEvaluationRerun: true };
const planHash = sha256(canonicalize(plan));
const manifestHash = sha256(canonicalize(mutationManifest));
await mkdir(path.join(out, 'approval'), { recursive: true });
const pendingSession = { status: 'PENDING_HUMAN_INPUT', runId, planHash, mutationManifestHash: manifestHash, plan, mutationManifest, expiresAt: new Date(Date.now() + 300000).toISOString() };
await save('approval/pending-session.json', pendingSession);
console.log(JSON.stringify({ status: 'PENDING_HUMAN_INPUT', runId, repositoryCommit: plan.commit, planHash, mutationManifestHash: manifestHash, projectName, traceId, codespace, existingProjectCount: projects.length, challengeFormat: 'APPROVE <10-character Crockford Base32 code>' }, null, 2));
const service = new HumanApprovalService(store, async session => session.role === 'human');
const issued = await service.issueShortCode({ plan, repositoryCommit: plan.commit, mutationManifest }, { authenticated: true, identity: 'interactive-human', role: 'human' });
await save('approval/pending-session.json', { ...pendingSession, status: 'SHORT_CODE_PENDING_HUMAN_INPUT', approvalId: issued.approvalId, expiresAt: issued.expiresAt });
console.log(JSON.stringify({ status: 'SHORT_CODE_PENDING_HUMAN_INPUT', runId, expiresAt: issued.expiresAt, challenge: `APPROVE ${issued.token}` }, null, 2));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let entered = '';
try { entered = (await rl.question('Enter APPROVE <10-character code>: ')).trim(); } finally { rl.close(); }
const gate = new AuthorizedMutationGate(store);
let approval;
try {
if (!/^APPROVE [0-9ABCDEFGHJKMNPQRSTVWXYZ]{10}$/.test(entered)) throw new Error('malformed approval input');
approval = await gate.execute({ plan, repositoryCommit: plan.commit, mutationManifest }, entered.slice(8), { manifest: mutationManifest, apply: async () => {
  const beforeProjectList = await client.request('GET', `/tracer/project/?name=${encodeURIComponent(projectName)}`, { unwrap: null });
  let matches = beforeProjectList?.result?.projects || [];
  let projectResponse = null;
  if (matches.length > 1) throw new Error('multiple canonical projects after approval; refusing to guess');
  if (matches.length === 0) {
    try { projectResponse = await client.request('POST', '/tracer/project/', { body: { model_type: 'GenerativeLLM', name: projectName, trace_type: 'observe' }, unwrap: null }); }
    catch (error) {
      const retryList = await client.request('GET', `/tracer/project/?name=${encodeURIComponent(projectName)}`, { unwrap: null });
      matches = retryList?.result?.projects || [];
      if (matches.length !== 1) throw error;
    }
    if (projectResponse) {
      const confirmList = await client.request('GET', `/tracer/project/?name=${encodeURIComponent(projectName)}`, { unwrap: null });
      matches = confirmList?.result?.projects || [];
    }
  }
  const targetProject = matches[0];
  const targetProjectId = targetProject?.id;
  if (!targetProjectId || targetProject?.name !== projectName) throw new Error('created or resolved project identity failed verification');
  await save('checkpoint-project-resolved.json', { runId, capturedAt: new Date().toISOString(), project: { id: targetProjectId, name: targetProject.name, model_type: targetProject.model_type, trace_type: targetProject.trace_type }, responseSha256: sha256(JSON.stringify(targetProject)) });
  const traceBefore = await getTraceWithBoundedRetry(legacyProjectId);
  const traceBeforeValue = traceBefore?.result?.trace;
  if (!traceBeforeValue || normalizeId(traceBeforeValue.id) !== normalizeId(traceId)) throw new Error('trace changed before update');
  const updateBody = { project: targetProjectId, ...Object.fromEntries(writableFields.filter(field => Object.hasOwn(traceBeforeValue, field)).map(field => [field, traceBeforeValue[field]])) };
  const updatePath = `/tracer/trace/${traceBeforeValue.id}/`;
  const updateRequest = { method: 'PUT', path: updatePath, traceIdStored: traceId, traceIdReturned: traceBeforeValue.id, targetProjectId, bodyFields: Object.keys(updateBody), bodySha256: sha256(JSON.stringify(updateBody)) };
  await save('checkpoint-trace-update-attempt.json', { runId, capturedAt: new Date().toISOString(), request: updateRequest });
  let updateResponse;
  try { updateResponse = await client.request('PUT', updatePath, { body: updateBody, unwrap: null }); }
  catch (error) {
    await save('checkpoint-trace-update-failure.json', { runId, failedAt: new Date().toISOString(), request: updateRequest, status: error?.status || null, code: error?.code || null, message: error?.message || String(error), requestId: error?.requestId || null });
    throw error;
  }
  await save('checkpoint-trace-update-success.json', { runId, completedAt: new Date().toISOString(), request: updateRequest, response: updateResponse, responseSha256: sha256(JSON.stringify(updateResponse)) });
  const traceAfter = await getTraceWithBoundedRetry(targetProjectId);
  const after = traceAfter?.result?.trace;
  const fullAfter = JSON.stringify(traceAfter);
  if (!after || normalizeId(after.id) !== normalizeId(traceId) || after.project !== targetProjectId || !fullAfter.includes('mission5.model.prediction') || !fullAfter.includes('0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0')) throw new Error('post-update trace identity, project, model span, or run correlation failed');
  const spaceBefore = await ghJson(['codespace', 'view', '-c', codespace, '--json', 'name,repository,state,owner,lastUsedAt']);
  assertCodespaceIdentity(spaceBefore, authorizedCodespaceRepository);
  let stopResponse = null;
  if (spaceBefore.state === 'Available') stopResponse = await execFile(gh, ['codespace', 'stop', '-c', codespace], { cwd: root, windowsHide: true });
  const spaceAfter = await ghJson(['codespace', 'view', '-c', codespace, '--json', 'name,repository,state,owner,lastUsedAt']);
  assertCodespaceIdentity(spaceAfter, authorizedCodespaceRepository);
  if (spaceAfter.state !== 'Shutdown') throw new Error('authorized Codespace did not reach Shutdown');
  await save('trace-attribution-before.json', { project: legacyProjectId, trace: traceBefore, responseSha256: sha256(JSON.stringify(traceBefore)) });
  await save('trace-project-create-or-resolve.json', { projectResponse, resolvedProject: targetProject, responseSha256: sha256(JSON.stringify(targetProject)) });
  await save('trace-update.json', { endpoint: `/tracer/trace/${traceId}/`, body: { project: targetProjectId, preservedFieldNames: Object.keys(updateBody).filter(key => key !== 'project') }, response: updateResponse, responseSha256: sha256(JSON.stringify(updateResponse)) });
  await save('trace-attribution-after.json', { project: targetProjectId, traceId, returnedTraceId: after.id, trace: traceAfter, responseSha256: sha256(JSON.stringify(traceAfter)), sameTraceId: normalizeId(after.id) === normalizeId(traceId), modelSpanPresent: fullAfter.includes('mission5.model.prediction'), runCorrelationPresent: fullAfter.includes('0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0') });
  await save('codespace-before.json', spaceBefore); await save('codespace-stop.json', { attempted: Boolean(stopResponse), stdout: stopResponse?.stdout || '', stderr: stopResponse?.stderr || '' }); await save('codespace-after.json', spaceAfter);
  return { targetProjectId, traceId, codespaceState: spaceAfter.state };
} });
} catch (error) {
  let consumedAt = null;
  try { const records = JSON.parse(await readFile(store, 'utf8')); consumedAt = records.find(record => record.approvalId === issued.approvalId)?.consumedAt || null; } catch {}
  await save('approval/pending-session.json', { ...pendingSession, status: consumedAt ? 'APPROVED_EXECUTION_FAILED' : 'APPROVAL_FAILED', approvalId: issued.approvalId, expiresAt: issued.expiresAt, consumedAt, error: { name: error?.name || 'Error', message: error?.message || String(error) } });
  throw error;
}
const approvalRecords = JSON.parse(await readFile(store, 'utf8'));
const consumed = approvalRecords.find(record => record.approvalId === issued.approvalId);
const approvalResult = { approvalId: issued.approvalId, expiresAt: issued.expiresAt, consumedAt: consumed?.consumedAt || null, result: approval };
await save('approval/approval-result.json', approvalResult);
await save('approval/pending-session.json', { ...pendingSession, status: 'APPROVED_EXECUTED', approvalId: issued.approvalId, expiresAt: issued.expiresAt, consumedAt: consumed?.consumedAt || null });
console.log(JSON.stringify({ status: 'CLOSEOUT_COMPLETE', runId, evidence: out, approvalId: issued.approvalId, consumedAt: consumed?.consumedAt || null, targetProjectId: approval?.targetProjectId, traceId, codespaceState: approval?.codespaceState }, null, 2));
