import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mission6PlanHash } from '../dist/mission6.js';

const exec = promisify(execFile); const root = path.resolve('.'); const commit = (await exec('git', ['rev-parse', 'HEAD'], { cwd: root })).stdout.trim(); const runId = randomUUID();
const base = { schemaVersion: 1, mission: '006', kind: 'mission6-execution', runId, repository: 'sahariar-nur/aftermath', commit, authorizedCodespace: 'literate-space-pancake-4qrxr74wxwq5hqrr9', fixture: { name: 'docker-multi-container-demo', repository: 'https://github.com/ArtemRivnyi/docker-multi-container-demo.git', license: 'MIT', commit: '58527d51b06e089e398b3a131b097d66f864f9af' }, operations: [
  'start and verify only the authorized Codespace',
  'run Mission 006 preflight inside the authorized Codespace',
  'run the independent Compose fixture with a reviewed isolated override and bounded resources',
  'capture startup, monitoring, failure detection, recovery, and cleanup evidence',
  'run the complete Mission 005-derived demo three consecutive times with unique run IDs',
  'perform the clean authorized-repository clone setup using no copied credentials or artifacts',
  'run final tests, typecheck, build, secret scan, and diff checks',
  'stop and verify only the authorized Codespace'
], boundedRecovery: { maxAttemptsPerOperation: 2, timeoutMinutes: 20, noNewRepository: true, noNewCodespace: true, noMission5Rerun: true }, cleanup: ['docker compose down -v only for isolated project names created by this plan', 'remove only plan-owned temporary directories', 'stop exact authorized Codespace and verify SHUTDOWN'], evidenceRoot: `artifacts/mission-006/${runId}`, createdAt: new Date().toISOString() };
const plan = { ...base, planHash: mission6PlanHash(base) }; const out = path.join(root, 'artifacts', 'mission-006', 'plans'); await mkdir(out, { recursive: true }); const file = path.join(out, `${runId}.json`); await writeFile(file, JSON.stringify(plan, null, 2), { flag: 'wx', mode: 0o600 }); console.log(JSON.stringify({ status: 'PLAN_READY_FOR_HUMAN_APPROVAL', runId, commit, planHash: plan.planHash, evidence: path.relative(root, file), operations: plan.operations }, null, 2));
