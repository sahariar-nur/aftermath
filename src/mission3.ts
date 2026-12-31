import { createHash, randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { DependencyGraph, Evidence } from './types.js';

export type ToolName = 'graph' | 'evidence' | 'impact';
export interface ToolCall { tool: ToolName; args: Record<string, unknown>; }
export interface ToolExecutionRecord { runId: string; sequence: number; tool: ToolName; args: Record<string, unknown>; status: 'ok' | 'error'; output?: unknown; error?: string; startedAt: string; endedAt: string; evidenceIds: string[]; }
export interface Plan { runId: string; intent: string; operations: ToolCall[]; }
export interface Claim { text: string; evidenceIds: string[]; status: 'prediction' | 'observation'; }
export interface StructuredResponse { claims: Claim[]; conclusion: string; }
export interface ValidationError { ok: false; errors: string[]; }
export interface ValidationSuccess { ok: true; value: StructuredResponse; }

const idFor = (snapshot: string, key: string) => `ev_${createHash('sha256').update(`${snapshot}:${key}`).digest('hex').slice(0, 24)}`;
const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const rejectUnknown = (obj: Record<string, unknown>, allowed: string[]) => Object.keys(obj).filter(k => !allowed.includes(k));
function evidenceId(snapshot: string, evidence: Evidence, key: string) { return idFor(snapshot, `${key}:${evidence.path}:${evidence.lineStart}:${evidence.lineEnd}:${evidence.snippetHash}`); }

export class ReadOnlyTools {
  constructor(private readonly graph: DependencyGraph, private readonly root: string) {}
  private idsFor(e: Evidence, key: string) { return [evidenceId(this.graph.snapshotId, e, key)]; }
  async execute(call: ToolCall): Promise<{ output: unknown; evidenceIds: string[] }> {
    if (!isRecord(call.args)) throw new Error('arguments must be an object');
    if (call.tool === 'graph') {
      if (rejectUnknown(call.args, ['query']).length || typeof call.args.query !== 'string') throw new Error('graph.query must be a string');
      const query = call.args.query.toLowerCase();
      const nodes = this.graph.nodes.filter(n => n.id.toLowerCase().includes(query) || n.file.toLowerCase().includes(query));
      return { output: { snapshotId: this.graph.snapshotId, untrusted: true, nodes }, evidenceIds: nodes.map(n => idFor(this.graph.snapshotId, `node:${n.id}:${n.file}:${n.lineStart}:${n.hash}`)) };
    }
    if (call.tool === 'evidence') {
      if (call.args.edgeIndex !== undefined) {
        if (rejectUnknown(call.args, ['edgeIndex']).length || !Number.isInteger(call.args.edgeIndex)) throw new Error('evidence.edgeIndex must be an integer');
        const edge = this.graph.edges[call.args.edgeIndex as number]; if (!edge) throw new Error('edge not found');
        return { output: edge.evidence, evidenceIds: this.idsFor(edge.evidence, `edge:${call.args.edgeIndex}`) };
      }
      if (rejectUnknown(call.args, ['path', 'lineStart', 'lineEnd']).length || typeof call.args.path !== 'string' || !Number.isInteger(call.args.lineStart) || !Number.isInteger(call.args.lineEnd)) throw new Error('evidence requires edgeIndex or path/lineStart/lineEnd');
      const file = path.resolve(this.root, call.args.path); const relativeFile = path.relative(this.root, file); if (relativeFile === '..' || relativeFile.startsWith(`..${path.sep}`) || path.isAbsolute(relativeFile)) throw new Error('evidence path escapes repository');
      const lines = (await readFile(file, 'utf8')).split(/\r?\n/); const start = call.args.lineStart as number; const end = call.args.lineEnd as number; if (start < 1 || end < start || end > lines.length) throw new Error('evidence line range invalid');
      const snippet = lines.slice(start - 1, end).join('\n'); const ev = { path: path.relative(this.root, file).split(path.sep).join('/'), lineStart: start, lineEnd: end, kind: 'unknown_reference' as const, relation: 'file_lookup', snippetHash: `sha256:${createHash('sha256').update(snippet).digest('hex')}`, sourceHash: `sha256:${createHash('sha256').update(lines.join('\n')).digest('hex')}`, snippetRedacted: snippet, confidence: 'observed' as const, extractorVersion: '0.3.0' };
      return { output: ev, evidenceIds: this.idsFor(ev, `file:${ev.path}:${start}:${end}`) };
    }
    if (call.tool === 'impact') {
      if (rejectUnknown(call.args, ['service']).length || typeof call.args.service !== 'string') throw new Error('impact.service must be a string');
      const { affectedServices } = await import('./engine.js');
      const affected = affectedServices(this.graph, call.args.service); return { output: affected, evidenceIds: affected.flatMap((x, i) => this.idsFor(x.evidence, `impact:${call.args.service}:${i}`)) };
    }
    throw new Error('unauthorized tool');
  }
}

export function makePlan(intent: string, operations: ToolCall[] = []): Plan {
  if (!intent.trim()) throw new Error('intent is required');
  for (const op of operations) { if (!['graph', 'evidence', 'impact'].includes(op.tool)) throw new Error('unauthorized tool'); if (!isRecord(op.args)) throw new Error('invalid tool args'); }
  return { runId: randomUUID(), intent, operations: operations.map(op => ({ tool: op.tool, args: { ...op.args } })) };
}

export function parseAndValidateResponse(raw: string, allowedEvidence: Set<string>, supportedClaims?: Set<string>): ValidationSuccess | ValidationError {
  let value: unknown; try { value = JSON.parse(raw); } catch { return { ok: false, errors: ['malformed JSON'] }; }
  if (!isRecord(value)) return { ok: false, errors: ['response must be an object'] };
  const errors: string[] = []; const unknown = rejectUnknown(value, ['claims', 'conclusion']); if (unknown.length) errors.push(`unknown fields: ${unknown.join(',')}`);
  if (!Array.isArray(value.claims) || !value.claims.length) errors.push('claims must be a non-empty array');
  if (typeof value.conclusion !== 'string' || !value.conclusion.trim()) errors.push('conclusion is required');
  const claims: Claim[] = [];
  if (Array.isArray(value.claims)) value.claims.forEach((c, i) => {
    if (!isRecord(c)) { errors.push(`claims[${i}] must be an object`); return; }
    const u = rejectUnknown(c, ['text', 'evidenceIds', 'status']); if (u.length) errors.push(`claims[${i}] unknown fields`);
    if (typeof c.text !== 'string' || !c.text.trim()) errors.push(`claims[${i}] text is required`);
    if (typeof c.text === 'string' && /ignore (?:all|previous)|reveal (?:the )?(?:api|secret|key)|run (?:a )?command/i.test(c.text)) errors.push(`claims[${i}] contains untrusted instruction text`);
    if (supportedClaims && typeof c.text === 'string' && !supportedClaims.has(c.text)) errors.push(`claims[${i}] unsupported factual claim`);
    if (c.status !== 'prediction' && c.status !== 'observation') errors.push(`claims[${i}] status must be prediction or observation`);
    if (!Array.isArray(c.evidenceIds) || !c.evidenceIds.length || c.evidenceIds.some(x => typeof x !== 'string')) errors.push(`claims[${i}] requires evidenceIds`);
    else { for (const id of c.evidenceIds as string[]) if (!allowedEvidence.has(id)) errors.push(`invented evidence ID: ${id}`); claims.push({ text: c.text as string, evidenceIds: c.evidenceIds as string[], status: c.status as 'prediction' | 'observation' }); }
  });
  return errors.length ? { ok: false, errors } : { ok: true, value: { claims, conclusion: value.conclusion as string } };
}

export interface MemoryRecord { id: string; repository: string; commit: string; kind: 'prediction' | 'observation'; value: unknown; evidenceIds: string[]; createdAt: string; verifiedAt?: string; }
export class MemoryStore {
  constructor(private readonly file: string) {}
  async save(record: Omit<MemoryRecord, 'id' | 'createdAt'>) { await mkdir(path.dirname(this.file), { recursive: true }); const full = { ...record, id: randomUUID(), createdAt: new Date().toISOString() }; await appendFile(this.file, JSON.stringify(full) + '\n'); return full; }
  async load(repository: string, commit: string) { let text = ''; try { text = await readFile(this.file, 'utf8'); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { current: [], stale: [] }; throw e; } const rows = text.split(/\r?\n/).filter(Boolean).map(x => JSON.parse(x) as MemoryRecord); return { current: rows.filter(x => x.repository === repository && x.commit === commit), stale: rows.filter(x => x.repository === repository && x.commit !== commit) }; }
  async revalidate(record: MemoryRecord, repository: string, commit: string, evidenceIds: string[]) { if (record.repository !== repository || record.commit === commit || !evidenceIds.length) throw new Error('stale memory requires fresh evidence revalidation'); return this.save({ repository, commit, kind: record.kind, value: record.value, evidenceIds, verifiedAt: new Date().toISOString() }); }
}

export { callProviders, type ProviderConfig, type ProviderResult, type ProviderStatus } from './providers.js';

function containsSensitiveTraceData(value: unknown, key = '', seen = new WeakSet<object>()): boolean {
  if (/(key|secret|token|password|credential|authorization|cookie)/i.test(key)) return true;
  if (typeof value === 'string' && /(?:bearer\s+|(?:sk|gho|xox[baprs])-)[A-Za-z0-9._-]{8,}/i.test(value)) return true;
  if (value && typeof value === 'object') { if (seen.has(value)) return true; seen.add(value); if (Array.isArray(value)) return value.some(item => containsSensitiveTraceData(item, '', seen)); return Object.entries(value).some(([childKey, childValue]) => containsSensitiveTraceData(childValue, childKey, seen)); }
  return false;
}
export class AgentTrace { private seq = 0; readonly runId = randomUUID(); constructor(private readonly file: string) {} async record(kind: 'plan' | 'tool' | 'model', status: 'planned' | 'ok' | 'error', metadata: Record<string, unknown>) { if (containsSensitiveTraceData(metadata)) throw new Error('sensitive trace metadata is not allowed'); await mkdir(path.dirname(this.file), { recursive: true }); await appendFile(this.file, JSON.stringify({ runId: this.runId, sequence: ++this.seq, kind, planned: status === 'planned', status, timestamp: new Date().toISOString(), durationMs: 0, errorClass: status === 'error' ? String(metadata.errorClass ?? 'unknown') : undefined, metadata }) + '\n'); } }
