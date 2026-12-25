import path from 'node:path';
import { canonicalJson, sha256 } from './mission5.js';
export function mission6PlanHash(plan: Record<string, unknown>): string { const { planHash: _ignored, ...body } = plan; return sha256(canonicalJson(body)); }
export function validateMission6PlanPath(input: string): string { if (!input || /[*?\[\]]/.test(input)) throw new Error('plan path must be one explicit file; wildcards are not allowed'); const resolved = path.resolve(input); if (!resolved.toLowerCase().endsWith('.json')) throw new Error('plan path must point to one JSON file'); return resolved; }
