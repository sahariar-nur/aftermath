import { authorizedCodespace } from '../dist/mission6.js';
import { randomUUID } from 'node:crypto';
import { execFile as execFileCallback } from 'node:child_process';
import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { stdin as input, stdout as output } from 'node:process';
import { register, ProjectType } from '@traceai/fi-core';
import { OpenAIInstrumentation } from '@traceai/openai';
import OpenAI from 'openai';
import { Client as FutureAGIClient } from '@future-agi/sdk';
import { loadProjectEnv } from './project-env.mjs';
import { analyzeRepository } from '../dist/engine.js';
import { ReadOnlyTools, makePlan } from '../dist/mission3.js';
import { HumanApprovalService, AuthorizedMutationGate, canonicalize } from '../dist/mission4.js';
import { copySandboxTree, createPrediction, createRunPlan, sha256, writeImmutableJson, hasRetrievedFutureTrace, phaseHttpSuccessPolicy, extractConciseModelText, compareModelHttpPrediction, normalizeCapturedHttpOutcome, parseRestartCounts } from '../dist/mission5.js';
import { comparePrediction } from '../dist/mission5.js';
import { createMission5Certificate, verifyMission5Certificate, hashEvidenceFiles } from '../dist/mission5-certificate.js';
import { redisDiagnosticsSource } from './redis-diagnostics.mjs';
import { runMission5Evaluations } from './mission5-evaluate.mjs';

const execFile = promisify(execFileCallback);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gh = path.join(root, 'tools', 'gh', 'bin', process.platform === 'win32' ? 'gh.exe' : 'gh');
const codespace = authorizedCodespace();
const fixture = path.join(root, 'fixtures', 'awesome-compose', 'nginx-nodejs-redis');
const provenance = '2fee7d3e736cd8a6576bdbc8ac8b85508b5f5959';
const evidenceRoot = path.join(root, 'evidence', 'mission5', 'gate');
const forceNewRun = process.env.MISSION5_NEW_RUN === '1';
const runLockPath = path.join(evidenceRoot, '.mission5-run.lock');
let runLockOwned = false;
process.on('exit', () => {
  if (runLockOwned) {
    try { rmSync(runLockPath, { recursive: true, force: true }); } catch { /* fail closed on next launch */ }
  }
});
async function acquireRunLock() {
  await mkdir(evidenceRoot, { recursive: true });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await writeFile(runLockPath, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }), { flag: 'wx', mode: 0o600 });
      runLockOwned = true;
      return;
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      let owner = null;
      try { owner = JSON.parse(await readFile(runLockPath, 'utf8')); } catch {
        console.error(JSON.stringify({ status: 'BLOCKED_RUN_LOCK_UNREADABLE', reason: 'an existing Mission 005 reservation cannot be authenticated; refusing to remove it' }));
        process.exit(2);
      }
      let active = false;
      if (Number.isInteger(owner?.pid)) {
        try { process.kill(owner.pid, 0); active = true; } catch { active = false; }
      }
      if (active) {
        console.error(JSON.stringify({ status: 'BLOCKED_RUN_IN_PROGRESS', ownerPid: owner.pid, startedAt: owner.startedAt, reason: 'another Mission 005 orchestrator owns the atomic run reservation' }));
        process.exit(2);
      }
      await rm(runLockPath, { recursive: true, force: true });
    }
  }
  console.error(JSON.stringify({ status: 'BLOCKED_RUN_RESERVATION_RACE', reason: 'could not atomically reserve the Mission 005 orchestrator after stale-lock recovery' }));
  process.exit(2);
}
await acquireRunLock();
async function resolveRun() {
  if (forceNewRun) return { runId: randomUUID(), mode: 'new' };
  const currentCommit = (await execFile('git', ['rev-parse', 'HEAD'], { cwd: root })).stdout.trim();

  let entries = [];
  try { entries = await readdir(evidenceRoot, { withFileTypes: true }); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
  const candidates = [];
  for (const entry of entries.filter(item => item.isDirectory())) {
    const dir = path.join(evidenceRoot, entry.name);
    try {
      const pending = JSON.parse(await readFile(path.join(dir, 'approval', 'pending-session.json'), 'utf8'));
      const approvals = JSON.parse(await readFile(path.join(dir, 'approval', 'approval-store.json'), 'utf8').catch(() => '[]'));
      const approvalConsumed = Array.isArray(approvals) && approvals.some(item => item && item.consumedAt);
      const summaryExists = await readFile(path.join(dir, 'run-summary.json'), 'utf8').then(() => true).catch(() => false);
      candidates.push({ runId: entry.name, pending, summaryExists, approvalConsumed });
    } catch (error) {
      if (/^[0-9a-f-]{36}$/i.test(entry.name)) candidates.push({ runId: entry.name, pending: { repositoryCommit: null }, summaryExists: false, malformed: true });
    }
  }
  const malformed = candidates.find(item => item.malformed);
  if (malformed) return { runId: malformed.runId, mode: 'malformed' };
  candidates.sort((a, b) => Date.parse(b.pending?.plan?.createdAt || 0) - Date.parse(a.pending?.plan?.createdAt || 0));
  const latest = candidates[0];
  if (!latest) return { runId: randomUUID(), mode: 'new' };
  if (latest.malformed) return { runId: latest.runId, mode: 'malformed' };
  if (latest.pending?.repositoryCommit !== currentCommit) return { runId: latest.runId, mode: 'commit-mismatch', expected: currentCommit, actual: latest.pending?.repositoryCommit };
  if (latest.summaryExists || latest.pending?.status === 'APPROVED_EXECUTED') return { runId: latest.runId, mode: 'completed' };
  if (latest.approvalConsumed) return { runId: latest.runId, mode: 'interrupted' };
  if (latest.pending?.status === 'PENDING_HUMAN_INPUT' && Date.parse(latest.pending.approvalExpiry) <= Date.now()) return { runId: latest.runId, mode: 'expired' };
  if (latest.pending?.status === 'PENDING_HUMAN_INPUT') return { runId: latest.runId, mode: 'pending' };
  if (latest.pending?.status === 'APPROVED_EXECUTING') return { runId: latest.runId, mode: 'interrupted' };
  return { runId: latest.runId, mode: 'blocked-existing' };
}
const resolvedRun = await resolveRun();
if (resolvedRun.mode === 'completed') { console.log(JSON.stringify({ status: 'ALREADY_COMPLETED', runId: resolvedRun.runId, evidence: path.join('evidence', 'mission5', 'gate', resolvedRun.runId) })); process.exit(0); }
if (resolvedRun.mode === 'expired') { console.error(JSON.stringify({ status: 'BLOCKED_APPROVAL_EXPIRED', runId: resolvedRun.runId, reason: 'existing approval expired; set MISSION5_NEW_RUN=1 only after preflight and fresh human approval is intentionally required' })); process.exit(2); }
if (resolvedRun.mode === 'commit-mismatch') { console.error(JSON.stringify({ status: 'BLOCKED_COMMIT_MISMATCH', runId: resolvedRun.runId, expectedCommit: resolvedRun.expected, recordedCommit: resolvedRun.actual, reason: 'existing evidence is bound to a different commit; set MISSION5_NEW_RUN=1 only after preflight and independent review' })); process.exit(2); }
if (resolvedRun.mode === 'pending') { console.error(JSON.stringify({ status: 'BLOCKED_APPROVAL_SESSION_EXISTS', runId: resolvedRun.runId, reason: 'an existing unconsumed approval session exists; do not create a second challenge' })); process.exit(2); }
if (resolvedRun.mode === 'interrupted') { console.error(JSON.stringify({ status: 'BLOCKED_INTERRUPTED_APPROVAL', runId: resolvedRun.runId, reason: 'approval was consumed by a prior process without a completed run; fail closed and require explicit new scope' })); process.exit(2); }
if (resolvedRun.mode === 'malformed') { console.error(JSON.stringify({ status: 'BLOCKED_MALFORMED_SESSION', runId: resolvedRun.runId, reason: 'persisted lifecycle evidence is malformed; fail closed and preserve evidence' })); process.exit(2); }
if (resolvedRun.mode === 'blocked-existing') { console.error(JSON.stringify({ status: 'BLOCKED_EXISTING_SESSION_STATE', runId: resolvedRun.runId, reason: 'unrecognized persisted Mission 005 session state; fail closed' })); process.exit(2); }
const runId = resolvedRun.runId;
const out = path.join(root, 'evidence', 'mission5', 'gate', runId);
const execGh = (args, options = {}) => execFile(gh, args, { cwd: root, maxBuffer: 20 * 1024 * 1024, timeout: 20 * 60 * 1000, killSignal: 'SIGTERM', ...options });
const save = async (file, value) => { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2), { mode: 0o600 }); };
const ask = async text => { const rl = readline.createInterface({ input, output }); try { return await rl.question(text); } finally { rl.close(); } };
const remote = script => execGh(['codespace', 'ssh', '-c', codespace, '--', script]);
const tar = async (source, archive) => execFile('tar', ['-czf', archive, '-C', source, '.'], { cwd: root });
const copyVariant = async (base, name, mutate) => {
  const dir = path.join(base, name);
  await copySandboxTree(fixture, dir);
  await rm(path.join(dir, 'artifacts'), { recursive: true, force: true });
  if (mutate) { const file = path.join(dir, 'web', 'server.js'); const text = await readFile(file, 'utf8'); await writeFile(file, mutate(text)); }
  const archive = path.join(base, name + '.tar.gz'); await tar(dir, archive);
  return { archive, hash: sha256(await readFile(archive)) };
};
const transfer = async (archive, name) => {
  const target = '/tmp/aftermath-m5-' + runId + '/' + name;
  const data = await readFile(archive);
  await new Promise((resolve, reject) => {
    const child = spawn(gh, ['codespace', 'ssh', '-c', codespace, '--', 'cat > ' + target], { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] });
    let stderr = ''; child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    const timer = setTimeout(() => { try { child.kill('SIGTERM'); } catch {} reject(new Error('tar transfer timed out')); }, 10 * 60 * 1000);
    child.on('error', error => { clearTimeout(timer); reject(error); }); child.on('close', code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error('tar transfer failed: ' + stderr)); });
    child.stdin.end(data);
  });
};
const runRemoteFixture = async (archiveName, phase, stopRedis, projectName) => {
  const remoteRoot = '/tmp/aftermath-m5-' + runId + '/' + phase;
  const httpPolicy = phaseHttpSuccessPolicy(stopRedis);
  const requireHttpSuccess = httpPolicy.postRedisRequired ? '1' : '0';
  const startedAt = new Date().toISOString();
  await save(path.join(out, 'checkpoints', phase + '.started.json'), { runId, phase, projectName, startedAt, status: 'STARTED' });
  const script = [
    'set +e',
    'rm -rf ' + remoteRoot,
    'mkdir -p ' + remoteRoot,
    'tar -xzf /tmp/aftermath-m5-' + runId + '/' + archiveName + ' -C ' + remoteRoot,
    'cd ' + remoteRoot,
    'trap \'docker compose -p ' + projectName + ' down -v >down-on-exit.log 2>&1 || true\' EXIT',
    stopRedis
      ? 'docker compose -p ' + projectName + ' up -d --build >up.log 2>&1; up=$?'
      : 'docker compose -p ' + projectName + ' up -d --build redis >redis-up.log 2>&1; redisup=$?; redisready=1; for attempt in $(seq 1 20); do if docker compose -p ' + projectName + ' exec -T redis redis-cli ping 2>/dev/null | grep -q PONG; then redisready=0; break; fi; sleep 1; done; docker compose -p ' + projectName + ' up -d --build web1 web2 >web-up.log 2>&1; webup=$?; web1ready=1; web2ready=1; for attempt in $(seq 1 20); do if curl -fsS --max-time 2 -o /dev/null http://127.0.0.1:81/; then web1ready=0; fi; if curl -fsS --max-time 2 -o /dev/null http://127.0.0.1:82/; then web2ready=0; fi; if [ "$web1ready" -eq 0 ] && [ "$web2ready" -eq 0 ]; then break; fi; sleep 1; done; docker compose -p ' + projectName + ' up -d nginx >nginx-up.log 2>&1; nginxup=$?; cat redis-up.log web-up.log nginx-up.log >up.log; up=0; for code in $redisup $redisready $webup $web1ready $web2ready $nginxup; do [ "$code" -eq 0 ] || up=1; done',
    'sleep 8',
    'echo ---UP_LOG; cat up.log 2>/dev/null',
    'echo ---PRE_PS; docker compose -p ' + projectName + ' ps --format json; preps=$?',
    'echo ---PRE_RESTARTS; docker compose -p ' + projectName + ' ps -q | xargs -r docker inspect --format "{{.Name}} restart={{.RestartCount}}"; prerestarts=$?',
    'echo ---PRE_LOGS; docker compose -p ' + projectName + ' logs --no-color; prelogs=$?',
    'prehttp=1; for attempt in $(seq 1 12); do curl -sS --max-time 10 -D pre.headers -o pre.body -w HTTP_STATUS=%{http_code}\\\\n http://127.0.0.1:80; prehttp=$?; [ "$prehttp" -eq 0 ] && break; sleep 2; done',
    stopRedis ? 'docker compose -p ' + projectName + ' stop redis >redis-stop.log 2>&1; redisstop=$?' : 'redisstop=NA',
    'sleep 5',
    'echo ---POST_PS; docker compose -p ' + projectName + ' ps --format json; postps=$?',
    'echo ---POST_RESTARTS; docker compose -p ' + projectName + ' ps -q | xargs -r docker inspect --format "{{.Name}} restart={{.RestartCount}}"; postrestarts=$?',
    'echo ---POST_LOGS; docker compose -p ' + projectName + ' logs --no-color; postlogs=$?',
    'posthttp=1; for attempt in $(seq 1 12); do curl -sS --max-time 10 -D post.headers -o post.body -w HTTP_STATUS=%{http_code}\\\\n http://127.0.0.1:80; posthttp=$?; [ "$posthttp" -eq 0 ] && break; [ "' + requireHttpSuccess + '" -eq 1 ] || break; sleep 2; done',
    'docker compose -p ' + projectName + ' down -v >down.log 2>&1; down=$?',
    'overall=0; for code in $up $preps $prerestarts $prelogs $postps $postrestarts $postlogs $down; do case "$code" in NA|0) ;; *) overall=1 ;; esac; done; if [ "$redisstop" != "NA" ] && [ "$redisstop" != "0" ]; then overall=1; fi; if [ "$prehttp" != "0" ]; then overall=1; fi; if [ "' + requireHttpSuccess + '" -eq 1 ] && [ "$posthttp" != "0" ]; then overall=1; fi',
    'echo EXIT_CODES up=$up preps=$preps prerestarts=$prerestarts prelogs=$prelogs prehttp=$prehttp redisstop=$redisstop postps=$postps postrestarts=$postrestarts postlogs=$postlogs posthttp=$posthttp down=$down overall=$overall',
    'echo ---PRE_HEADERS; cat pre.headers 2>/dev/null',
    'echo ---POST_HEADERS; cat post.headers 2>/dev/null',
    'echo ---REDIS_STOP; cat redis-stop.log 2>/dev/null',
    'echo ---DOWN; cat down.log 2>/dev/null',
    'exit $overall'
  ].join('\n');
  let result;
  try { result = await remote(script); } catch (error) { await save(path.join(out, 'checkpoints', phase + '.failed.json'), { runId, phase, endedAt: new Date().toISOString(), status: 'FAILED', errorClass: error?.name || 'Error', errorCode: error?.code || null, message: String(error?.message || error).slice(0, 500) }); throw error; }
  const endedAt = new Date().toISOString();
  const parsedExit = String(result.stdout ?? '').match(/overall=(\d+)/)?.[1];
  // execFile resolves only after the SSH process exits successfully; it does not
  // expose a `code` property on the resolved value. A resolved result therefore
  // records transport success explicitly instead of turning `undefined` into 1.
  const record = { schemaVersion: 2, phase, stopRedis, remoteRoot, projectName, command: script, startedAt, endedAt, exitCode: parsedExit === undefined ? 1 : Number(parsedExit), sshExitCode: 0, stdout: result.stdout, stderr: result.stderr, stdoutHash: sha256(Buffer.from(result.stdout ?? '', 'utf8')), stderrHash: sha256(Buffer.from(result.stderr ?? '', 'utf8')), rawEncoding: 'utf8-bytes-of-ssh-capture', restartCountsCaptured: result.stdout?.includes('---PRE_RESTARTS') && result.stdout?.includes('---POST_RESTARTS') };
  await save(path.join(out, 'checkpoints', phase + '.completed.json'), { runId, phase, endedAt, status: record.exitCode === 0 ? 'COMPLETED' : 'FAILED', exitCode: record.exitCode, stdoutHash: record.stdoutHash, stderrHash: record.stderrHash });
  return record;
};
const traceReceipt = async (traceId, env, projectId = null) => {
  const baseUrl = env.FI_BASE_URL || 'https://api.futureagi.com';
  const client = new FutureAGIClient({ apiKey: env.FI_API_KEY, secretKey: env.FI_SECRET_KEY, baseUrl });
  const normalizedTraceId = /^[0-9a-f]{32}$/i.test(traceId) ? `${traceId.slice(0, 8)}-${traceId.slice(8, 12)}-${traceId.slice(12, 16)}-${traceId.slice(16, 20)}-${traceId.slice(20)}` : traceId;
  const traceCandidates = [...new Set([normalizedTraceId, traceId])];
  let last;
  for (let attempt = 1; attempt <= 6; attempt++) {
    for (const candidate of traceCandidates) {
      const url = `${baseUrl}/tracer/trace/${candidate}/`;
      try {
      const query = projectId ? `?project_id=${encodeURIComponent(projectId)}` : '';
      const body = await client.request('GET', `/tracer/trace/${candidate}/${query}`, { unwrap: null });
      last = { status: 200, attempt, requestedTraceId: candidate, projectId, url: `${url}${query}`, body };
        const spans = body?.result?.observation_spans ?? body?.spans ?? body?.trace?.spans;
        if (body && body.status !== false && Array.isArray(spans) && spans.length) return last;
      } catch (error) {
        const status = Number(error?.status ?? error?.statusCode ?? 0) || null;
        last = { status, attempt, requestedTraceId: candidate, projectId, url: `${url}${projectId ? `?project_id=${encodeURIComponent(projectId)}` : ''}`, errorClass: error?.name || 'FutureAGIRequestError', errorCode: error?.code || null };
      }
    }
    await new Promise(resolve => setTimeout(resolve, 3000));
  }
  return last;
};
const restartCount = (text, service) => { const match = String(text ?? '').match(new RegExp(`${service}[^\\n]*restart=(\\d+)`)); return match ? Number(match[1]) : null; };
const observationFromRemote = (result, prediction, phase) => { const http = [...String(result.stdout ?? '').matchAll(/HTTP_STATUS=([0-9]{3})/g)].map(item => Number(item[1])); const rawBefore = http[0] ?? null; const rawAfter = http.at(-1) ?? null; const postExit = Number(String(result.stdout ?? '').match(/posthttp=(\d+)/)?.[1] ?? NaN); const beforeOutcome = normalizeCapturedHttpOutcome(rawBefore, 0); const afterOutcome = normalizeCapturedHttpOutcome(rawAfter, Number.isFinite(postExit) ? postExit : null); const restartCounts = parseRestartCounts(result.stdout, 'post'); return { schemaVersion: 1, observationId: randomUUID(), runId, phase, service: 'redis', command: { argv: ['docker', 'compose', '-p', result.projectName, 'up', '-d', '--build'], cwd: result.remoteRoot, timeoutMs: 600000, outputLimitBytes: 10000000, network: 'required' }, startedAt: result.startedAt, endedAt: result.endedAt, exitCode: result.exitCode, signal: null, timedOut: false, stdoutHash: result.stdoutHash, stderrHash: result.stderrHash, stdoutPath: `${phase}/remote-output.json`, stderrPath: `${phase}/remote-output.json`, facts: { redisState: result.stopRedis ? 'exited' : 'running', httpStatusBeforeRedisStop: beforeOutcome.status, httpStatusAfterRedisStop: afterOutcome.status, httpTransportAfterRedisStop: afterOutcome.transport, httpRequestExitCodeAfterRedisStop: Number.isFinite(postExit) ? postExit : null, web1Restarted: restartCounts.web1 === null ? null : restartCounts.web1 > 0, web2Restarted: restartCounts.web2 === null ? null : restartCounts.web2 > 0, nginxRestarted: restartCounts.nginx === null ? null : restartCounts.nginx > 0, httpOutputCaptured: String(result.stdout ?? '').includes('HTTP_STATUS=') }, restartCounts, artifactHashes: { stdout: result.stdoutHash, stderr: result.stderrHash } }; };

const { env } = await loadProjectEnv();
for (const key of ['FI_API_KEY', 'FI_SECRET_KEY', 'FI_PROJECT_NAME', 'FI_PROJECT_ID', 'FI_BASE_URL', 'FI_TRACES_URL', 'FI_COLLECTOR_ENDPOINT']) if (env[key]) process.env[key] = env[key];
await mkdir(out, { recursive: true });
for (const dir of ['baseline', 'proposed-change', 'safe-alternative', 'approval', 'evaluations', 'future-agi', 'certificates', 'cleanup']) await mkdir(path.join(out, dir), { recursive: true });
const provenanceCheck = (await execFile('git', ['-C', path.join(root, 'fixtures', 'awesome-compose'), 'rev-parse', 'HEAD'])).stdout.trim();
if (provenanceCheck !== provenance) throw new Error('fixture provenance mismatch: ' + provenanceCheck);
const commit = (await execFile('git', ['rev-parse', 'HEAD'])).stdout.trim();
await save(path.join(out, 'fixture-provenance.json'), { runId, fixture: 'nginx-nodejs-redis', provenance, codespace, commit, createdAt: new Date().toISOString() });
const projectName = phase => `aftermath-m5-${runId}-${phase}`;
const sourceOriginal = await readFile(path.join(fixture, 'web', 'server.js'), 'utf8');
const sourceProposed = sourceOriginal + '\n' + redisDiagnosticsSource + '\n';
const phaseManifest = phase => {
  const project = projectName(phase);
  const startupSequence = phase === 'safe-alternative' ? [`docker compose -p ${project} up -d --build redis`, `docker compose -p ${project} exec -T redis redis-cli ping (require PONG)`, `docker compose -p ${project} up -d --build web1 web2`, 'HTTP readiness checks on ports 81 and 82 (up to 20 attempts, one-second interval)', `docker compose -p ${project} up -d nginx`] : [`docker compose -p ${project} up -d --build`];
  return { composeProject: project, remoteRoot: `/tmp/aftermath-m5-${runId}/${phase}`, containers: ['redis', 'web1', 'web2', 'nginx'].map(service => `${project}-${service}-1`), network: `${project}_default`, declaredVolumes: [], bindMounts: [], startupSequence, commands: { up: phase === 'safe-alternative' ? startupSequence.join(' -> ') : startupSequence[0], stopRedis: phase === 'safe-alternative' ? null : `docker compose -p ${project} stop redis`, down: `docker compose -p ${project} down -v` } };
};
const evidenceManifest = { schemaVersion: 1, files: ['fixture-provenance.json', 'plan.json', 'model-prediction.json', 'prediction.json', 'archive-hashes.json', 'comparison.json', 'future-agi/receipt.json', 'evaluations/evaluation-results.json', 'baseline/remote-output.json', 'baseline/observation.json', 'proposed-change/remote-output.json', 'proposed-change/observation.json', 'safe-alternative/remote-output.json', 'safe-alternative/observation.json', 'approval/approval-metadata.json'] };
const evidenceManifestHash = sha256(canonicalize(evidenceManifest));
const mutationManifest = { schemaVersion: 1, fixture: 'nginx-nodejs-redis', provenance, codespace, target: 'isolated copies only', evidenceManifestHash, phases: { baseline: phaseManifest('baseline'), 'proposed-change': phaseManifest('proposed-change'), 'safe-alternative': phaseManifest('safe-alternative') }, sourceChange: { file: 'web/server.js', operation: 'append diagnostic Redis error listener to proposed isolated copy only', baseSha256: sha256(sourceOriginal), proposedSha256: sha256(sourceProposed), unifiedDiff: `@@\n app.listen(5000, function() {\n     console.log('Web application is listening on port 5000');\n });\n+\n+${redisDiagnosticsSource.split('\n').join('\n+')}` }, allowedCommands: ['baseline', 'proposed-change', 'safe-alternative'].flatMap(phase => [...phaseManifest(phase).startupSequence, ...(phaseManifest(phase).commands.stopRedis ? [phaseManifest(phase).commands.stopRedis] : []), phaseManifest(phase).commands.down]) };
const plan = await createRunPlan({ runId, repository: 'sahariar-nur/aftermath', commit, snapshotId: provenance, intent: 'Compare isolated official fixture baseline, diagnostic error-handling change, and no-mutation safe alternative', phases: ['baseline', 'proposed-change', 'safe-alternative'], mutationManifest });
await writeImmutableJson(path.join(out, 'plan.json'), plan);
const providerKey = env.GROQ_API_KEY || env.OPENAI_API_KEY;
if (!providerKey || !env.FI_API_KEY || !env.FI_SECRET_KEY) { await save(path.join(out, 'refusal.json'), { status: 'BLOCKED', reason: 'missing credentials for live model or Future AGI receipt', runId }); process.exit(2); }
const provider = env.GROQ_API_KEY && !env.OPENAI_API_KEY ? 'groq' : 'openai';
const model = provider === 'groq' ? 'openai/gpt-oss-20b' : (env.OPENAI_MODEL || 'gpt-4o-mini');
const baseURL = provider === 'groq' ? 'https://api.groq.com/openai/v1' : env.OPENAI_BASE_URL;
const futureProjectName = env.FI_PROJECT_NAME || 'aftermath-mission-005';
const futureClient = new FutureAGIClient({ apiKey: env.FI_API_KEY, secretKey: env.FI_SECRET_KEY, baseUrl: env.FI_BASE_URL || 'https://api.futureagi.com' });
let futureProjectId = env.FI_PROJECT_ID || null;
if (!futureProjectId) {
  try { const listed = await futureClient.request('GET', `/tracer/project/?name=${encodeURIComponent(futureProjectName)}`, { unwrap: null }); const projects = listed?.result?.projects || []; futureProjectId = projects.find(item => item?.name === futureProjectName)?.id || null; } catch { futureProjectId = null; }
}
if (!futureProjectId) throw new Error(`Future AGI project '${futureProjectName}' is not available; refusing to run without a trace project binding`);
const tracerProvider = register({ projectType: ProjectType.OBSERVE, projectName: futureProjectName });
const tracer = tracerProvider.getTracer('aftermath-mission-005');
const instrumentation = new OpenAIInstrumentation({});
instrumentation.setTracerProvider(tracerProvider);
instrumentation.manuallyInstrument(OpenAI);
const rootResult = await tracer.startActiveSpan('aftermath.mission5.root', async rootSpan => {
  rootSpan.setAttribute('mission.run_id', runId);
  rootSpan.setAttribute('mission.fixture', 'nginx-nodejs-redis');
  const localSandboxBase = path.join(root, 'test-tmp', 'mission5-' + runId);
  const graphRoot = path.join(localSandboxBase, 'analysis');
  await copySandboxTree(fixture, graphRoot);
  const graph = await tracer.startActiveSpan('mission5.tool.graph', async span => { const result = await analyzeRepository(graphRoot, path.join(graphRoot, 'artifacts', 'graph-trace.jsonl')); span.setAttribute('run_id', runId); span.end(); return result; });
  const tools = new ReadOnlyTools(graph, graphRoot);
  const agentPlan = makePlan('Investigate Redis dependency and predict service behavior', [{ tool: 'graph', args: { query: 'redis' } }, { tool: 'evidence', args: { path: 'web/server.js', lineStart: 1, lineEnd: 25 } }, { tool: 'impact', args: { service: 'redis' } }]);
  const toolResults = {};
  for (const call of agentPlan.operations) toolResults[call.tool] = await tracer.startActiveSpan('mission5.tool.' + call.tool, async span => { const result = await tools.execute(call); span.setAttribute('run_id', runId); span.end(); return result; });
  await save(path.join(out, 'tool-results.json'), { runId, toolResults });
  const prediction = createPrediction({ runId, repository: plan.repository, commit, snapshotId: provenance, phase: 'proposed-change', service: 'redis', expectedFacts: { redisState: 'exited', web1Restarted: false, web2Restarted: false, nginxRestarted: false }, assumptions: ['the proposed handler keeps web processes alive'], evidenceIds: Object.values(toolResults).flatMap(item => item.evidenceIds || []), confidence: 0.7, uncertainty: ['container timing'] });
  await writeImmutableJson(path.join(out, 'prediction.json'), prediction);
  const client = new OpenAI({ apiKey: providerKey, baseURL });
  const modelEvidence = String(toolResults.evidence?.output?.snippetRedacted ?? '').slice(0, 1200);
  const modelResult = await tracer.startActiveSpan('mission5.model.prediction', async span => { const modelStartedAt = new Date().toISOString(); const response = await client.chat.completions.create({ model, messages: [{ role: 'user', content: 'Run ' + runId + ': this prediction targets the proposed isolated copy after Redis is stopped. The proposed change only adds diagnostic Redis error handling; it does not synthesize an HTTP response. Use only this retrieved source evidence:\n' + modelEvidence + '\nReply with exactly one sentence under 20 words containing exactly one token: NO_HTTP_RESPONSE if the evidence supports a transport failure, an HTTP status code if the evidence supports a completed response, or UNRESOLVED when source evidence cannot determine transport completion. Do not include reasoning or alternatives.' }], max_tokens: 1024 }); const text = extractConciseModelText(response); const modelEndedAt = new Date().toISOString(); span.setAttribute('provider', provider); span.setAttribute('model', response.model || model); span.setAttribute('run_id', runId); span.end(); return { status: 'PASS', provider, model: response.model || model, responseId: response.id, finishReason: response.choices?.[0]?.finish_reason || null, text, startedAt: modelStartedAt, endedAt: modelEndedAt }; });
  await save(path.join(out, 'model-prediction.json'), { runId, ...modelResult });
  const base = localSandboxBase;
  const original = await copyVariant(base, 'original', null);
  const proposed = await copyVariant(base, 'proposed', text => text + '\n' + redisDiagnosticsSource + '\n');
  await save(path.join(out, 'archive-hashes.json'), { original: original.hash, proposed: proposed.hash });
  const store = path.join(out, 'approval', 'approval-store.json');
  const request = { plan, repositoryCommit: commit, mutationManifest: plan.mutationManifest };
  const bindingHash = sha256(canonicalize(plan));
  const mutationManifestHash = sha256(canonicalize(plan.mutationManifest));
  const approvalExpiry = new Date(Date.now() + 300_000).toISOString();
  await save(path.join(out, 'approval', 'pending-session.json'), { status: 'PENDING_HUMAN_INPUT', runId, repositoryCommit: commit, plan, planHash: plan.planHash, bindingHash, mutationManifestHash, approvalExpiry, challengeFormat: 'APPROVE <10-character Crockford Base32 code>', note: 'No Docker, Codespace, or remote command has run before approval.' });
  console.log(JSON.stringify({ status: 'PENDING_HUMAN_INPUT', runId, repositoryCommit: commit, mutationManifest: plan.mutationManifest, planHash: plan.planHash, bindingHash, mutationManifestHash, approvalExpiry, challengeFormat: 'APPROVE <10-character Crockford Base32 code>' }, null, 2));
  const service = new HumanApprovalService(store, async session => session.role === 'human');
  const shortApproval = await service.issueShortCode(request, { authenticated: true, identity: 'interactive-human', role: 'human' });
  console.log(JSON.stringify({ status: 'SHORT_CODE_PENDING_HUMAN_INPUT', runId, expiresAt: shortApproval.expiresAt, challenge: `APPROVE ${shortApproval.token}` }, null, 2));
  let approvedResult;
  let lastApprovalError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const entered = (await ask(`\nEnter APPROVE <10-character code> (attempt ${attempt}/3): `)).trim();
    if (!/^APPROVE [0-9ABCDEFGHJKMNPQRSTVWXYZ]{10}$/.test(entered)) { lastApprovalError = new Error('malformed approval input'); continue; }
    try {
      approvedResult = await new AuthorizedMutationGate(store).execute(request, entered.slice(8), { manifest: request.mutationManifest, apply: async () => {
    await remote('mkdir -p /tmp/aftermath-m5-' + runId);
    await transfer(original.archive, 'original.tar.gz'); await transfer(proposed.archive, 'proposed.tar.gz');
    const baseline = await runRemoteFixture('original.tar.gz', 'baseline', true, projectName('baseline')); await save(path.join(out, 'baseline', 'remote-output.json'), baseline);
    const proposedResult = await runRemoteFixture('proposed.tar.gz', 'proposed-change', true, projectName('proposed-change')); await save(path.join(out, 'proposed-change', 'remote-output.json'), proposedResult);
    const alternative = await runRemoteFixture('original.tar.gz', 'safe-alternative', false, projectName('safe-alternative')); await save(path.join(out, 'safe-alternative', 'remote-output.json'), alternative);
        return { baseline, proposedResult, alternative };
      }});
      break;
    } catch (error) { lastApprovalError = error; }
  }
  if (!approvedResult) { await service.invalidate(shortApproval.approvalId); throw lastApprovalError || new Error('human approval was not captured'); }
  const approved = { approvalId: shortApproval.approvalId, approverIdentityReference: shortApproval.approverIdentityReference, expiresAt: shortApproval.expiresAt, result: approvedResult };
  await save(path.join(out, 'approval', 'approval-metadata.json'), { status: 'APPROVED_EXECUTING', approvalId: approved.approvalId, approverIdentityReference: approved.approverIdentityReference, expiresAt: approved.expiresAt, planHash: plan.planHash, bindingHash, mutationManifestHash });
  const approvalRecords = JSON.parse(await readFile(store, 'utf8'));
  const consumed = Array.isArray(approvalRecords) ? approvalRecords.find(item => item.approvalId === approved.approvalId) : null;
  const approvalCompletion = { status: 'APPROVED_EXECUTED', approvalId: approved.approvalId, approverIdentityReference: approved.approverIdentityReference, expiresAt: approved.expiresAt, consumedAt: consumed?.consumedAt ?? null, repositoryCommit: commit, planHash: plan.planHash, bindingHash, mutationManifestHash };
  await save(path.join(out, 'approval', 'approval-metadata.json'), approvalCompletion);
  const pendingSession = JSON.parse(await readFile(path.join(out, 'approval', 'pending-session.json'), 'utf8'));
  await save(path.join(out, 'approval', 'pending-session.json'), { ...pendingSession, status: 'APPROVED_EXECUTED', consumedAt: consumed?.consumedAt ?? null });
  const { baseline, proposedResult, alternative } = approved.result;
  await tracerProvider.forceFlush?.();
  const receipt = await traceReceipt(rootSpan.spanContext().traceId, env, futureProjectId);
  await save(path.join(out, 'future-agi', 'receipt.json'), { runId, traceId: rootSpan.spanContext().traceId, projectName: futureProjectName, projectId: futureProjectId, receipt });
  const baselineObservation = observationFromRemote(baseline, prediction, 'baseline');
  const proposedObservation = observationFromRemote(proposedResult, prediction, 'proposed-change');
  const alternativeObservation = observationFromRemote(alternative, prediction, 'safe-alternative');
  await save(path.join(out, 'baseline', 'observation.json'), baselineObservation);
  await save(path.join(out, 'proposed-change', 'observation.json'), proposedObservation);
  await save(path.join(out, 'safe-alternative', 'observation.json'), alternativeObservation);
  const comparison = comparePrediction(prediction, proposedObservation, baselineObservation);
  const modelComparison = compareModelHttpPrediction(modelResult.text, { status: proposedObservation.facts.httpStatusAfterRedisStop, transport: proposedObservation.facts.httpTransportAfterRedisStop });
  await save(path.join(out, 'comparison.json'), { schemaVersion: 1, runId, predictionId: prediction.predictionId, observationId: proposedObservation.observationId, comparison, modelComparison, evidence: ['prediction.json', 'baseline/observation.json', 'proposed-change/observation.json'] });
  const evaluationReport = await runMission5Evaluations({ runId, out: path.join(out, 'evaluations') });
  const traceVerified = hasRetrievedFutureTrace(receipt);
  const cleanupVerified = [baseline, proposedResult, alternative].every(item => /down=0/.test(String(item.stdout ?? '')));
  const certificateReady = traceVerified && evaluationReport.blocked === 0 && evaluationReport.failed === 0 && comparison.status !== 'UNRESOLVED' && modelComparison.status !== 'UNRESOLVED' && cleanupVerified && Boolean(env.MISSION5_CERTIFICATE_KEY);
  if (certificateReady) {
    const evidenceFiles = ['fixture-provenance.json', 'plan.json', 'model-prediction.json', 'prediction.json', 'archive-hashes.json', 'comparison.json', 'future-agi/receipt.json', 'evaluations/evaluation-results.json', 'baseline/remote-output.json', 'baseline/observation.json', 'proposed-change/remote-output.json', 'proposed-change/observation.json', 'safe-alternative/remote-output.json', 'safe-alternative/observation.json', 'approval/approval-metadata.json'];
    const actualEvidenceManifestHash = await hashEvidenceFiles(out, evidenceFiles);
    const certificate = createMission5Certificate({ runId, repository: plan.repository, commit, fixture: { name: 'nginx-nodejs-redis', provenance, codespace }, planHash: plan.planHash, mutationManifestHash, evidenceManifestHash: actualEvidenceManifestHash, predictionComparison: { service: comparison, modelHttp: modelComparison }, evaluationResults: evaluationReport, traceReferences: { traceId: rootSpan.spanContext().traceId, projectId: futureProjectId, receiptStatus: receipt.status }, verification: { independent: false, verifiedAt: new Date().toISOString(), checks: ['evidence-hashes', 'trace-retrieval', 'hosted-evaluations', 'service-comparison', 'model-http-comparison', 'cleanup'], plannedEvidenceManifestHash: evidenceManifestHash } }, env.MISSION5_CERTIFICATE_KEY);
    await save(path.join(out, 'certificates', 'mission5-certificate.json'), certificate);
    await save(path.join(out, 'certificates', 'verification.json'), verifyMission5Certificate(certificate, env.MISSION5_CERTIFICATE_KEY, { runId, commit, planHash: plan.planHash, mutationManifestHash }));
  } else {
    await save(path.join(out, 'certificates', 'refusal.json'), { status: 'BLOCKED', reason: 'mandatory trace, hosted evaluations, service comparison, model comparison, cleanup, or protected certificate key unavailable', runId, traceVerified, hostedEvaluationBlocked: evaluationReport.blocked, hostedEvaluationFailed: evaluationReport.failed, comparisonStatus: comparison.status, modelComparisonStatus: modelComparison.status, cleanupVerified, certificateKeyConfigured: Boolean(env.MISSION5_CERTIFICATE_KEY) });
  }
  rootSpan.end();
  return { runId, modelResult, modelComparison, baseline, proposedResult, alternative, prediction, traceId: rootSpan.spanContext().traceId, futureProjectName, futureProjectId, receipt, comparison, evaluationReport, traceVerified, cleanupVerified };
});
await save(path.join(out, 'run-summary.json'), rootResult);
const finalStatus = rootResult.traceVerified && rootResult.evaluationReport?.blocked === 0 && rootResult.evaluationReport?.failed === 0 && rootResult.comparison?.status !== 'UNRESOLVED' && rootResult.modelComparison?.status !== 'UNRESOLVED' && rootResult.cleanupVerified ? 'PASS' : 'BLOCKED';
console.log(JSON.stringify({ status: finalStatus, runId, evidence: out, traceId: rootResult.traceId, model: rootResult.modelResult.model, comparison: rootResult.comparison?.status, modelComparison: rootResult.modelComparison?.status, traceVerified: rootResult.traceVerified, evaluations: { passed: rootResult.evaluationReport?.passed, failed: rootResult.evaluationReport?.failed, blocked: rootResult.evaluationReport?.blocked } }, null, 2));
if (finalStatus !== 'PASS') process.exitCode = 2;
