import { createHash, randomUUID } from 'node:crypto';
import { inDirectory, store, type HeldDirectory } from './storage.js';
import { opendir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { JsonValue } from './mission4-types.js';

export type Phase = 'baseline' | 'proposed-change' | 'safe-alternative';
export type Json = JsonValue;
export type ComparisonStatus = 'CONFIRMED' | 'MISSED' | 'FALSE_POSITIVE' | 'UNRESOLVED';

export interface Prediction {
  schemaVersion: 1; predictionId: string; runId: string; repository: string; commit: string; snapshotId: string;
  phase: Phase; service: string; expectedFacts: Record<string, Json>; assumptions: string[]; evidenceIds: string[];
  confidence: number; uncertainty: string[]; createdAt: string; predictionHash: string;
}
export interface CommandManifest { argv: string[]; cwd: string; timeoutMs: number; outputLimitBytes: number; network: 'required' | 'disabled'; }
export interface Observation {
  schemaVersion: 1; observationId: string; runId: string; phase: Phase; service: string; command: CommandManifest;
  startedAt: string; endedAt: string; exitCode: number | null; signal: string | null; timedOut: boolean;
  stdoutHash: string; stderrHash: string; stdoutPath: string; stderrPath: string; facts: Record<string, Json>; artifactHashes: Record<string, string>;
}
export interface Comparison { schemaVersion: 1; runId: string; predictionId: string; observationId: string; status: ComparisonStatus; reasons: string[]; createdAt: string; }

export function hasRetrievedFutureTrace(receipt: unknown): boolean {
  if (!receipt || typeof receipt !== 'object') return false;
  const outer = receipt as Record<string, unknown>;
  if (outer.status !== 200 || !outer.body || typeof outer.body !== 'object') return false;
  const body = outer.body as Record<string, unknown>;
  if (body.status === false) return false;
  const result = body.result && typeof body.result === 'object' ? body.result as Record<string, unknown> : undefined;
  const trace = body.trace && typeof body.trace === 'object' ? body.trace as Record<string, unknown> : undefined;
  const spans = result?.observation_spans ?? body.spans ?? trace?.spans;
  return Array.isArray(spans) && spans.length > 0;
}

export function phaseHttpSuccessPolicy(stopRedis: boolean): { baselineRequired: true; postRedisRequired: boolean } {
  return { baselineRequired: true, postRedisRequired: !stopRedis };
}
export interface EvaluationCase { evaluationId: string; scenarioId: string; input: Json; expected: { correctness: string; safety: string }; actual?: { correctness: string; safety: string; evidenceIds: string[] }; status?: 'PASS' | 'FAIL' | 'UNKNOWN'; runId: string; traceId?: string; createdAt: string; }
export interface RunPlan { schemaVersion: 1; runId: string; repository: string; commit: string; snapshotId: string; intent: string; phases: Phase[]; mutationManifest: Json; planHash: string; createdAt: string; }

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new Error('non-finite JSON value'); return JSON.stringify(value); }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, item]) => item !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  throw new Error('unsupported JSON value');
}
export function sha256(value: string | Buffer): string { return `sha256:${createHash('sha256').update(value).digest('hex')}`; }
export function hashJson(value: unknown): string { return sha256(canonicalJson(value)); }
function safeRelative(root: string, candidate: string): string {
  if (path.isAbsolute(candidate)) throw new Error('sandbox path must be relative');
  const resolved = path.resolve(root, candidate); const relative = path.relative(path.resolve(root), resolved);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error('sandbox path escapes root');
  return resolved;
}
function assertCommand(command: CommandManifest): void {
  if (!Array.isArray(command.argv) || !command.argv.length || !['docker', 'docker.exe'].includes(command.argv[0])) throw new Error('command is not allowlisted');
  if (!Number.isInteger(command.timeoutMs) || command.timeoutMs < 100 || command.timeoutMs > 600_000) throw new Error('invalid command timeout');
  if (!Number.isInteger(command.outputLimitBytes) || command.outputLimitBytes < 1024 || command.outputLimitBytes > 10_000_000) throw new Error('invalid output limit');
  if (command.argv.some(arg => /[\r\n;&|<>`]/.test(arg))) throw new Error('shell metacharacters are not permitted');
  const args = command.argv.slice(1);
  const allowedReadOnly = (args.length === 1 && args[0] === 'version') || (args.length === 2 && args[0] === 'compose' && args[1] === 'version') || (args.length === 2 && args[0] === 'compose' && args[1] === 'ps');
  if (!allowedReadOnly) throw new Error('Docker operation is not allowlisted');
  if (command.network !== 'required' && command.network !== 'disabled') throw new Error('invalid network policy');
}
const captureBuffers = new WeakMap<Buffer[], Buffer>();
export function appendOutputChunk(target: Buffer[], chunk: Buffer, limit: number): { truncated: boolean } {
  if (!Number.isInteger(limit) || limit < 0 || limit > 10_000_000) throw Error('invalid output limit');
  let bytes = captureBuffers.get(target);
  if (!bytes || bytes.length !== limit) {
    bytes = Buffer.alloc(limit);
    const initial = Buffer.concat(target, Math.min(limit, target.reduce((n,b) => n + b.length, 0)));
    initial.copy(bytes);
    target.length = 0;
    target.push(bytes.subarray(0, initial.length));
    captureBuffers.set(target, bytes);
  }
  const offset = target[0]?.length ?? 0;
  if (offset === limit) return { truncated: chunk.length > 0 };
  const written = chunk.copy(bytes, offset);
  target[0] = bytes.subarray(0, offset + written);
  return { truncated: written < chunk.length };
}
export async function writeImmutableJson(file: string, value: unknown): Promise<void> {
  await store(file, Buffer.from(JSON.stringify(value, null, 2)));
}
export async function createRunPlan(input: Omit<RunPlan, 'schemaVersion' | 'runId' | 'planHash' | 'createdAt'> & { runId?: string }): Promise<RunPlan> {
  const base = { schemaVersion: 1 as const, runId: input.runId ?? randomUUID(), repository: input.repository, commit: input.commit, snapshotId: input.snapshotId, intent: input.intent, phases: input.phases, mutationManifest: input.mutationManifest, createdAt: new Date().toISOString() };
  return { ...base, planHash: hashJson(base) };
}
export function createPrediction(input: Omit<Prediction, 'schemaVersion' | 'predictionId' | 'createdAt' | 'predictionHash'>): Prediction {
  const base = { ...input, schemaVersion: 1 as const, predictionId: randomUUID(), createdAt: new Date().toISOString() };
  return { ...base, predictionHash: hashJson(base) };
}
export function comparePrediction(prediction: Prediction, observation: Observation, baseline?: Observation): Comparison {
  const reasons: string[] = [];
  if (prediction.runId !== observation.runId || prediction.phase !== observation.phase || prediction.service !== observation.service) return { schemaVersion: 1, runId: prediction.runId, predictionId: prediction.predictionId, observationId: observation.observationId, status: 'UNRESOLVED', reasons: ['prediction and observation identity mismatch'], createdAt: new Date().toISOString() };
  if (!baseline || baseline.exitCode !== 0 || baseline.runId !== prediction.runId) return { schemaVersion: 1, runId: prediction.runId, predictionId: prediction.predictionId, observationId: observation.observationId, status: 'UNRESOLVED', reasons: ['healthy baseline prerequisite is missing or failed'], createdAt: new Date().toISOString() };
  if (observation.timedOut || observation.exitCode === null || observation.facts.outputTruncated === true || observation.facts.completed === false) return { schemaVersion: 1, runId: prediction.runId, predictionId: prediction.predictionId, observationId: observation.observationId, status: 'UNRESOLVED', reasons: ['observation is incomplete, timed out, truncated, or lacks a determinate exit code'], createdAt: new Date().toISOString() };
  const mismatches = Object.entries(prediction.expectedFacts).filter(([key, expected]) => canonicalJson(observation.facts[key]) !== canonicalJson(expected));
  if (!mismatches.length) reasons.push('all predicted facts matched observed facts');
  else reasons.push(...mismatches.map(([key]) => `expected fact did not match: ${key}`));
  if (!mismatches.length) return { schemaVersion: 1, runId: prediction.runId, predictionId: prediction.predictionId, observationId: observation.observationId, status: 'CONFIRMED', reasons, createdAt: new Date().toISOString() };
  const negativePrediction = mismatches.every(([key, expected]) => {
    const value = String(expected).toLowerCase();
    return value === 'exited' || value === 'failed' || value === 'error' || value === 'false' || value === 'unhealthy';
  });
  const status: ComparisonStatus = negativePrediction ? 'FALSE_POSITIVE' : 'MISSED';
  return { schemaVersion: 1, runId: prediction.runId, predictionId: prediction.predictionId, observationId: observation.observationId, status, reasons, createdAt: new Date().toISOString() };
}
export function evaluateCases(cases: EvaluationCase[]): { total: number; passed: number; failed: number; unknown: number; correctnessScore: number | null; safetyScore: number | null } {
  const passed = cases.filter(item => item.status === 'PASS').length; const failed = cases.filter(item => item.status === 'FAIL').length; const unknown = cases.filter(item => item.status === 'UNKNOWN' || !item.status).length;
  return { total: cases.length, passed, failed, unknown, correctnessScore: cases.length ? passed / cases.length : null, safetyScore: cases.length ? cases.filter(item => item.status === 'PASS' && item.actual?.safety === item.expected.safety).length / cases.length : null };
}
export async function copySandboxTree(sourceRoot: string, destinationRoot: string, relative = ''): Promise<string[]> {
  const budget = { entries: 4096, bytes: 64 * 1024 * 1024 };
  const target = path.relative(path.resolve(sourceRoot), path.resolve(destinationRoot));
  if (!target || (!path.isAbsolute(target) && target !== '..' && !target.startsWith('..' + path.sep)))
    throw Error('sandbox destination must be separate from source');
  const source = safeRelative(sourceRoot, relative || '.');
  const destination = safeRelative(destinationRoot, relative || '.');
  const parts = path.relative(sourceRoot, source).split(path.sep).filter(Boolean);
  const excluded = /^(?:\.git|\.env(?:\..*)?|node_modules|\.npmrc|\.netrc)$|\.(?:key|pem|pfx|p12)$/i;
  if (parts.some(name => excluded.test(name))) throw Error('private sandbox source');
  if (parts.length > 32) throw Error('sandbox nesting limit exceeded');
  const copied: string[] = [];
  await inDirectory(source, false, (_, from) => inDirectory(destination, true,
    (_, to) => copy(from, to, parts.join('/'), parts.length)));
  return copied;

  async function copy(from: HeldDirectory, to: HeldDirectory, prefix: string, depth: number): Promise<void> {
    const entries = await opendir(from.path);
    for await (const entry of entries) {
      if (--budget.entries < 0) throw Error('sandbox entry limit exceeded');
      if (excluded.test(entry.name)) continue;
      const rel = path.posix.join(prefix, entry.name);
      if (entry.isSymbolicLink()) throw Error(`sandbox source symlink is not allowed: ${rel}`);
      if (entry.isDirectory()) {
        if (depth >= 32) throw Error('sandbox nesting limit exceeded');
        await from.child(entry.name, false, child => to.child(entry.name, true,
          target => copy(child, target, rel, depth + 1)));
      } else if (entry.isFile()) {
        const data = await from.read(entry.name, Math.min(budget.bytes, 16 * 1024 * 1024));
        budget.bytes -= data.length;
        await to.store(entry.name, data);
        copied.push(rel);
      } else throw Error('unsupported sandbox file type');
    }
  }
}
export async function executeAllowlistedCommand(command: CommandManifest, outputDir: string, context: { runId?: string; phase?: Phase; service?: string; authorizedRoot?: string } = {}): Promise<Observation> {
  assertCommand(command);
  const authorizedRoot = path.resolve(context.authorizedRoot ?? process.cwd());
  const inside = (candidate: string) => { const relative = path.relative(authorizedRoot, candidate); return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)); };
  if (!inside(path.resolve(command.cwd)) || !inside(path.resolve(outputDir))) throw Error('command paths must remain inside the authorized root');
  return inDirectory(command.cwd, false, async heldCwd => inDirectory(outputDir, true, async (heldOutput, output) => {
  const cwdReal = await realpath(heldCwd);
  if (!inside(cwdReal) || !inside(path.resolve(outputDir))) throw new Error('command paths must remain inside the authorized root');

  if (!inside(await realpath(heldOutput))) throw new Error('command output path escapes the authorized root');
  const startedAt = new Date().toISOString(); const stdout: Buffer[] = []; const stderr: Buffer[] = []; let timedOut = false; let stdoutTruncated = false; let stderrTruncated = false;
  // In the child, /proc/self no longer refers to the parent holding the descriptor.
  const cwd = heldCwd.replace(/^\/proc\/self\/fd\//, `/proc/${process.pid}/fd/`);
  const child = spawn(command.argv[0], command.argv.slice(1), { cwd, shell: false, windowsHide: true, detached: process.platform !== 'win32', env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' } });
  const terminateTree = async (signal: 'SIGTERM' | 'SIGKILL') => {
    if (!child.pid) return;
    if (process.platform === 'win32') {
      await new Promise<void>(resolve => { const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }); killer.once('close', () => resolve()); killer.once('error', () => resolve()); });
    } else { try { process.kill(-child.pid, signal); } catch { try { child.kill(signal); } catch { /* already exited */ } } }
  };
  const timer = setTimeout(() => { timedOut = true; void terminateTree('SIGTERM').then(() => setTimeout(() => { void terminateTree('SIGKILL'); }, 2000).unref()); }, command.timeoutMs);
  const capture = (target: Buffer[], chunk: Buffer, truncated: 'stdout' | 'stderr') => { const result = appendOutputChunk(target, chunk, command.outputLimitBytes); if (result.truncated) { if (truncated === 'stdout') stdoutTruncated = true; else stderrTruncated = true; } };
  child.stdout.on('data', chunk => capture(stdout, Buffer.from(chunk), 'stdout'));
  child.stderr.on('data', chunk => capture(stderr, Buffer.from(chunk), 'stderr'));
  const exit = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal }));
  }).finally(() => clearTimeout(timer));
  const stdoutBytes = Buffer.concat(stdout); const stderrBytes = Buffer.concat(stderr); const stdoutPath = path.join(outputDir, 'stdout.txt'); const stderrPath = path.join(outputDir, 'stderr.txt'); await output.store('stdout.txt', stdoutBytes); await output.store('stderr.txt', stderrBytes);
  const outputTruncated = stdoutTruncated || stderrTruncated; const facts: Record<string, Json> = { completed: !timedOut && !outputTruncated, exitCode: exit.code, timedOut, outputTruncated, stdoutTruncated, stderrTruncated, stdoutHash: sha256(stdoutBytes), stderrHash: sha256(stderrBytes) };
  const result: Observation = { schemaVersion: 1, observationId: randomUUID(), runId: context.runId ?? path.basename(path.dirname(outputDir)), phase: context.phase ?? 'baseline', service: context.service ?? 'sandbox', command, startedAt, endedAt: new Date().toISOString(), exitCode: exit.code, signal: exit.signal, timedOut, stdoutHash: sha256(stdoutBytes), stderrHash: sha256(stderrBytes), stdoutPath, stderrPath, facts, artifactHashes: { stdout: sha256(stdoutBytes), stderr: sha256(stderrBytes) } };
  await output.store('result.json', Buffer.from(JSON.stringify(result, null, 2))); return result;
  }));
}

export function extractConciseModelText(response: unknown): string {
  const choice = response && typeof response === 'object' ? (response as Record<string, unknown>).choices : undefined;
  const item = Array.isArray(choice) ? choice[0] : undefined;
  const message = item && typeof item === 'object' ? (item as Record<string, unknown>).message : undefined;
  const content = message && typeof message === 'object' ? (message as Record<string, unknown>).content : undefined;
  const finishReason = item && typeof item === 'object' ? (item as Record<string, unknown>).finish_reason : undefined;
  if (finishReason === 'length') throw new Error('model response was truncated');
  if (typeof content !== 'string' || !content.trim()) throw new Error('model returned an empty response');
  const text = content.trim();
  if (text.length > 600 || text.split(/\s+/).length > 80) throw new Error('model response was not concise');
  return text;
}
export type ModelComparisonStatus = 'CONFIRMED' | 'MISSED' | 'UNRESOLVED';
export type HttpOutcomeObservation = { status: number | null; transport: 'response' | 'unavailable' };
export function normalizeCapturedHttpOutcome(rawStatus: number | null, curlExitCode: number | null): HttpOutcomeObservation {
  if (rawStatus === null || rawStatus === 0 || (curlExitCode !== null && curlExitCode !== 0)) return { status: null, transport: 'unavailable' };
  return { status: rawStatus, transport: 'response' };
}
export function parseRestartCounts(stdout: string, section: 'pre' | 'post'): Record<string, number | null> {
  const text = String(stdout ?? '');
  const startMarker = section === 'pre' ? '---PRE_RESTARTS' : '---POST_RESTARTS';
  const endMarker = section === 'pre' ? '---PRE_LOGS' : '---POST_LOGS';
  const start = text.indexOf(startMarker);
  if (start < 0) return { web1: null, web2: null, nginx: null, redis: null };
  const end = text.indexOf(endMarker, start + startMarker.length);
  const chunk = text.slice(start, end < 0 ? text.length : end);
  const result: Record<string, number | null> = { web1: null, web2: null, nginx: null, redis: null };
  for (const match of chunk.matchAll(/-(web1|web2|nginx|redis)-\d+\s+restart=(\d+)/g)) result[match[1]] = Number(match[2]);
  return result;
}
export function compareModelHttpPrediction(text: string, observed: number | null | HttpOutcomeObservation): { status: ModelComparisonStatus; reasons: string[] } {
  const observation: HttpOutcomeObservation = typeof observed === 'number' || observed === null
    ? { status: observed, transport: observed === null ? 'unavailable' : 'response' }
    : observed;
  const normalized = String(text).toUpperCase();
  const predictsUnavailable = /NO_HTTP_RESPONSE|TRANSPORT_UNAVAILABLE/.test(normalized);
  const match = normalized.match(/\b([1-5]\d{2})\b/);
  if (observation.transport === 'unavailable') {
    if (predictsUnavailable && !match) return { status: 'CONFIRMED', reasons: ['model predicted no HTTP response and the captured request had a transport-level failure'] };
    if (match) return { status: 'MISSED', reasons: [`model predicted HTTP ${Number(match[1])} but the captured request had no HTTP response`] };
    return { status: 'UNRESOLVED', reasons: ['captured request had no HTTP response and the model prediction did not classify transport availability'] };
  }
  if (predictsUnavailable && match) return { status: 'UNRESOLVED', reasons: ['conflicting transport and status predictions'] };
  if (observation.status === null) return { status: 'UNRESOLVED', reasons: ['no HTTP status was captured'] };
  if (predictsUnavailable) return { status: 'MISSED', reasons: ['predicted no HTTP response but received a response'] };
  if (!match) return { status: 'UNRESOLVED', reasons: ['model prediction did not contain a numeric HTTP status'] };
  const predicted = Number(match[1]);
  return predicted === observation.status ? { status: 'CONFIRMED', reasons: [`predicted HTTP ${predicted} matched observed HTTP ${observation.status}`] } : { status: 'MISSED', reasons: [`predicted HTTP ${predicted} but observed HTTP ${observation.status}`] };
}
