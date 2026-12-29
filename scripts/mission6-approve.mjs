import { validateRuntimePlan, mutationManifest } from './mission6-manifest.mjs';
import { readRegular, store as storeBytes } from '../dist/storage.js';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { HumanApprovalService, AuthorizedMutationGate, canonicalize, sha256 } from '../dist/mission4.js';
import { projectRoot } from './project-env.mjs';
import { mission6PlanHash, validateMission6PlanPath, validateMission6ExecutionPlan } from '../dist/mission6.js';

const planIndex = process.argv.indexOf('--plan'); const planFile = planIndex >= 0 ? process.argv[planIndex + 1] : undefined; if (!planFile) { console.error('usage: npm run mission6:approve -- --plan artifacts/mission-006/plans/<run-id>.json'); process.exit(2); }
const planPath = validateMission6PlanPath(planFile); const plan = validateMission6ExecutionPlan(JSON.parse((await readRegular(planPath)).toString('utf8'))); const expectedHash = mission6PlanHash(plan); if (expectedHash !== plan.planHash) throw new Error('plan hash mismatch');
const head = (await import('node:child_process')).execFileSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8' }).trim(); validateRuntimePlan(plan, head);
if (!input.isTTY || !output.isTTY) throw Error('interactive approval required');
if (planPath !== path.join(projectRoot,'artifacts','mission-006','plans',plan.runId+'.json')) throw Error('incorrect plan path');
const root = path.join(projectRoot, 'artifacts', 'mission-006', plan.runId, 'approval'); const store = path.join(root, 'approval-store.json'); const request = { plan, repositoryCommit: plan.commit, mutationManifest: mutationManifest(plan) }; const service = new HumanApprovalService(store, async session => session.role === 'human' && session.authenticated);
const approval = await service.issueShortCode(request, { authenticated: true, identity: 'interactive-human', role: 'human' }, 30 * 60 * 1000);
console.log(JSON.stringify({ status: 'PENDING_HUMAN_INPUT', runId: plan.runId, commit: plan.commit, planHash: plan.planHash, expiresAt: approval.expiresAt, challenge: `APPROVE ${approval.token}`, terminal: 'Human confirmation required in this session.' }, null, 2));
const rl = readline.createInterface({ input, output }); let consumed = false; try { for (let attempt = 1; attempt <= 3; attempt++) { const entered = (await rl.question(`Enter APPROVE <10-character code> (attempt ${attempt}/3): `)).trim(); if (!/^APPROVE [0-9ABCDEFGHJKMNPQRSTVWXYZ]{10}$/.test(entered)) continue; try { await new AuthorizedMutationGate(store).execute(request, entered.slice(8), { manifest: request.mutationManifest, apply: async () => {
  const bytes = await readRegular(store);
  const record = JSON.parse(String(bytes)).find(item => item.approvalId === approval.approvalId);
  if (!record?.consumedAt) throw Error('missing consumption record');
  const receipt = {status:'APPROVED_PENDING_EXECUTION',runId:plan.runId,approvalId:record.approvalId,
    approverIdentityReference:record.approverIdentityReference,consumedAt:record.consumedAt,expiresAt:record.expiresAt,
    commit:head,planHash:plan.planHash,mutationManifestHash:sha256(canonicalize(request.mutationManifest)),storeHash:sha256(bytes)};
  await storeBytes(path.join(root,'approval-consumed.json'),Buffer.from(JSON.stringify(receipt,null,2)));
  console.log(JSON.stringify(receipt,null,2));
} }); consumed = true; break; } catch {} } } finally { rl.close(); }
if (!consumed) { console.error(JSON.stringify({ status: 'APPROVAL_FAILED', runId: plan.runId, reason: 'approval was not validly consumed' })); process.exit(2); }
