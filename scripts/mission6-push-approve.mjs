import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mission6PushPlanHash, validateMission6PushPlan, pushApprovalRoot, Mission6PushApprovalService } from '../dist/mission6-approval.js';
const root = path.resolve('.'); const file = process.argv[process.argv.indexOf('--plan') + 1];
if (!file) throw new Error('usage: npm run mission6:push-approve -- --plan <push-plan.json> [--delegated] [--consume --approval-id <id> [--token <code>]]');
const planPath = path.resolve(file); const plan = validateMission6PushPlan(JSON.parse(await readFile(planPath, 'utf8'))); const storeRoot = pushApprovalRoot(root, plan); const service = new Mission6PushApprovalService(storeRoot);
const consume = process.argv.includes('--consume'); const delegated = process.argv.includes('--delegated');
if (!consume) {
  const issued = delegated ? await service.issueExplicitDelegation(plan, 'explicit-user-directive') : await service.issueShortCode(plan, 'interactive-human');
  await mkdir(storeRoot, { recursive: true });
  console.log(JSON.stringify({ status: delegated ? 'DELEGATION_RECORDED' : 'PENDING_HUMAN_INPUT', authorizationType: issued.authorizationType ?? 'short-code', approvalId: issued.approvalId, expiresAt: issued.expiresAt, evidence: path.relative(root, storeRoot) }, null, 2));
} else {
  const approvalId = process.argv[process.argv.indexOf('--approval-id') + 1]; const tokenIndex = process.argv.indexOf('--token'); const token = tokenIndex >= 0 ? process.argv[tokenIndex + 1] : undefined;
  if (!approvalId) throw new Error('--approval-id is required for --consume');
  const receipt = await service.consume(plan, approvalId, token); console.log(JSON.stringify({ status: receipt.status, authorizationType: receipt.authorizationType, approvalId: receipt.approvalId, evidence: path.relative(root, path.join(storeRoot, 'approval-consumed.json')) }, null, 2));
}
