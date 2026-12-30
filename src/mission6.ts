import path from 'node:path';
import { canonicalJson, sha256 } from './mission5.js';
export const codespacePin = 'sha256:23c0ac4f78baa827e9e26a6b82409b8a091d123a26c711f3f1b75d05480cde8f';
export function authorizedCodespace(): string {
  const name = process.env.AFTERMATH_CODESPACE;
  if (!name || sha256(name) !== codespacePin) throw new Error('Missing or unapproved AFTERMATH_CODESPACE');
  return name;
}
export function mission6PlanHash(plan: Record<string, unknown>): string { const { planHash: _ignored, ...body } = plan; return sha256(canonicalJson(body)); }
export function validateMission6PlanPath(input: string): string { if (!input || /[*?\[\]]/.test(input)) throw new Error('plan path must be one explicit file; wildcards are not allowed'); const resolved = path.resolve(input); if (!resolved.toLowerCase().endsWith('.json')) throw new Error('plan path must point to one JSON file'); return resolved; }
const executionKeys = new Set(['schemaVersion', 'mission', 'kind', 'runId', 'repository', 'commit', 'authorizedCodespace', 'fixture', 'operations', 'boundedRecovery', 'cleanup', 'evidenceRoot', 'createdAt', 'planHash']);
export function validateMission6ExecutionPlan(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('execution plan must be an object');
  const plan = value as Record<string, unknown>; const unknown = Object.keys(plan).filter(key => !executionKeys.has(key)); if (unknown.length) throw new Error(`execution plan has unknown fields: ${unknown.join(',')}`);
  for (const key of ['schemaVersion', 'mission', 'kind', 'runId', 'repository', 'commit', 'authorizedCodespace', 'fixture', 'operations', 'boundedRecovery', 'cleanup', 'evidenceRoot', 'createdAt', 'planHash']) if (!(key in plan)) throw new Error(`execution plan missing required field: ${key}`);
  if (plan.schemaVersion !== 1 || plan.mission !== '006' || plan.kind !== 'mission6-execution') throw new Error('execution plan discriminator is invalid');
  if (typeof plan.runId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(plan.runId) || plan.evidenceRoot !== 'artifacts/mission-006/' + plan.runId || typeof plan.commit !== 'string' || !/^[0-9a-f]{40}$/i.test(plan.commit)) throw new Error('execution plan identity is invalid');
  if (typeof plan.repository !== 'string' || plan.repository !== 'sahariar-nur/aftermath' || typeof plan.authorizedCodespace !== 'string' || plan.authorizedCodespace !== codespacePin) throw new Error('execution plan target is invalid');
  if (!Array.isArray(plan.operations) || !plan.operations.length || !plan.operations.every(item => typeof item === 'string')) throw new Error('execution plan operations are invalid');
  if (!Array.isArray(plan.cleanup) || !plan.cleanup.length || !plan.cleanup.every(item => typeof item === 'string')) throw new Error('execution plan cleanup is invalid');
  if (!plan.fixture || typeof plan.fixture !== 'object' || Array.isArray(plan.fixture) || !plan.boundedRecovery || typeof plan.boundedRecovery !== 'object' || Array.isArray(plan.boundedRecovery)) throw new Error('execution plan bounds are invalid');
  if (typeof plan.evidenceRoot !== 'string' || !plan.evidenceRoot || typeof plan.createdAt !== 'string' || !Number.isFinite(Date.parse(plan.createdAt))) throw new Error('execution plan provenance is invalid');
  if (typeof plan.planHash !== 'string' || plan.planHash !== mission6PlanHash(plan)) throw new Error('execution plan hash mismatch'); return plan;
}
