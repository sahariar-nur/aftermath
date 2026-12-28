import { executionBody } from './mission6-manifest.mjs';
import { store as storeBytes } from '../dist/storage.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mission6PlanHash } from '../dist/mission6.js';

const exec = promisify(execFile); const root = path.resolve('.'); const commit = (await exec('git', ['rev-parse', 'HEAD'], { cwd: root })).stdout.trim(); const runId = randomUUID();
const base = executionBody(runId, commit, new Date().toISOString());
const plan = { ...base, planHash: mission6PlanHash(base) }; const out = path.join(root, 'artifacts', 'mission-006', 'plans'); const file = path.join(out, `${runId}.json`); await storeBytes(file, Buffer.from(JSON.stringify(plan, null, 2))); console.log(JSON.stringify({ status: 'PLAN_READY_FOR_HUMAN_APPROVAL', runId, commit, planHash: plan.planHash, evidence: path.relative(root, file), operations: plan.operations }, null, 2));
