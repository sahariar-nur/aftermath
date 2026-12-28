import { readRegular } from '../dist/storage.js';
import path from 'node:path';
import { validateMission6PushPlan, pushApprovalRoot, Mission6PushApprovalService } from '../dist/mission6-approval.js';
const root = path.resolve('.'); const file = process.argv[process.argv.indexOf('--plan') + 1];
if (!file) throw new Error('usage: npm run mission6:push-approve -- --plan <push-plan.json>');
const planPath = path.resolve(file); const plan = validateMission6PushPlan(JSON.parse((await readRegular(planPath)).toString('utf8'))); const storeRoot = pushApprovalRoot(root, plan); const service = new Mission6PushApprovalService(storeRoot);
if (process.argv.includes('--delegated')) throw Error('interactive approval required');
if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error('interactive terminal required');
const issued = await service.issueShortCode(plan, 'interactive-human', 1800000);
const {createInterface} = await import('node:readline/promises');
const rl = createInterface({input:process.stdin, output:process.stdout});
try {
  console.log(plan.allowedMutation, plan.planHash, plan.expectedPreviousRemoteSha);
  const answer = await rl.question('Enter APPROVE ' + issued.token + ' to authorize this exact push: ');
  if (answer.trim() !== 'APPROVE ' + issued.token) throw Error('approval rejected');
  const receipt = await service.consume(plan, issued.approvalId, issued.token);
  console.log(JSON.stringify({status:receipt.status,approvalId:receipt.approvalId}));
} finally { rl.close(); }
