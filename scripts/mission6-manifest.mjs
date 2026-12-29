import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {canonicalize,sha256,withFileLock} from '../dist/mission4.js';
import {mission6PlanHash} from '../dist/mission6.js';

export function executionBody(runId, commit, createdAt) {
  return { schemaVersion: 1, mission: '006', kind: 'mission6-execution', runId, repository: 'sahariar-nur/aftermath', commit, authorizedCodespace: 'literate-space-pancake-4qrxr74wxwq5hqrr9', fixture: { name: 'docker-multi-container-demo', repository: 'https://github.com/ArtemRivnyi/docker-multi-container-demo.git', license: 'MIT', commit: '58527d51b06e089e398b3a131b097d66f864f9af' }, operations: [
  'start and verify only the authorized Codespace',
  'run Mission 006 preflight inside the authorized Codespace',
  'stage only pinned server.js, redis-client.js, MIT notice, reviewed production package files and scripts/mission6-demo.sh in a fresh temporary directory',
  'build the API with npm ci --omit=dev --ignore-scripts using the reviewed qs override and production lock sha256 662d41d64b4651c2bcc856511e626f7c0f1bc13ff40450dd7ca98c8452de0a18',
  'use node:20-bookworm-slim, redis:7-bookworm and traefik:v2.10 with static routing, one API replica, internal network, ephemeral Redis and no host ports or Docker socket',
  'run scripts/mission6-demo.sh with 0.5 CPU, 192 MiB and 64 PIDs per service, stop/start only isolated Redis, remove the plan-owned API image and retain safe logs',
  'capture startup, monitoring, failure detection, recovery, and cleanup evidence',
  'run the complete Mission 005-derived demo three consecutive times with unique run IDs',
  'perform the clean authorized-repository clone setup using no copied credentials or artifacts',
  'run final tests, typecheck, build, secret scan, and diff checks',
  'stop and verify only the authorized Codespace'
], boundedRecovery: { maxAttemptsPerOperation: 2, timeoutMinutes: 20, noNewRepository: true, noNewCodespace: true, noMission5Rerun: true }, cleanup: ['docker compose down -v only for isolated project names created by this plan', 'remove only plan-owned temporary directories', 'stop exact authorized Codespace and verify SHUTDOWN'], evidenceRoot: `artifacts/mission-006/${runId}`, createdAt };
}
export function mutationManifest({operations,boundedRecovery,cleanup,fixture,authorizedCodespace}) {
  return {operations,boundedRecovery,cleanup,fixture,authorizedCodespace};
}

export function validateRuntimePlan(plan, head) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(plan.runId) ||
      plan.commit !== head || plan.createdAt !== new Date(plan.createdAt).toISOString())
    throw Error('execution identity mismatch');
  const expected = executionBody(plan.runId, head, plan.createdAt);
  if (plan.planHash !== mission6PlanHash(expected) || !isDeepStrictEqual(plan, {...expected, planHash:plan.planHash}))
    throw Error('unapproved execution manifest');
  return plan;
}

export async function claimRuntime(plan, head, directory, now = Date.now()) {
  validateRuntimePlan(plan, head);
  const manifest = sha256(canonicalize(mutationManifest(plan)));
  return withFileLock(path.join(directory, 'approval-store.json'), async held => {
    const receipt = JSON.parse(String(await held.read('approval-consumed.json')));
    const bytes = await held.read('approval-store.json');
    const matches = JSON.parse(String(bytes)).filter(row => row.approvalId === receipt.approvalId);
    const record = matches[0];
    if (matches.length !== 1 || receipt.status !== 'APPROVED_PENDING_EXECUTION' ||
        receipt.runId !== plan.runId || receipt.commit !== head || record.repositoryCommit !== head ||
        receipt.storeHash !== sha256(bytes) || receipt.planHash !== plan.planHash ||
        record.planHash !== plan.planHash || record.bindingHash !== plan.planHash ||
        receipt.approverIdentityReference !== record.approverIdentityReference ||
        receipt.mutationManifestHash !== manifest || record.mutationManifestHash !== 'sha256:' + manifest ||
        !(Date.parse(record.consumedAt) <= now) || record.consumedAt !== receipt.consumedAt ||
        !(Date.parse(record.expiresAt) > now) || receipt.expiresAt !== record.expiresAt)
      throw Error('execution receipt mismatch or expired');
    const claim = {id:plan.runId,head,planHash:plan.planHash,approvalId:record.approvalId,claimedAt:new Date(now).toISOString()};
    await held.store('execution-claimed.json', Buffer.from(JSON.stringify(claim)));
    return claim;
  });
}

export const approvedFiles = Object.freeze({
  'api/server.js':'3413aca8041f1f3e22969ee1547a742492173fc43839f97067af7f8294acedf0',
  'api/redis-client.js':'52f5c75ac8076aa5dbed016452c10e63a10eca765e9502bfb844f18e7af97173',
  'api/package.json':'ba3447207840690bcb4b11a0a948c8dea29e8b39aecdbdac80ef856a90629f93',
  'api/package-lock.json':'662d41d64b4651c2bcc856511e626f7c0f1bc13ff40450dd7ca98c8452de0a18',
  'api/LICENSE':'6a9ec1cddca975722e686819a62376cd2fc3fa0f1edd75467b000f620a3eaaca',
  'scripts/mission6-demo.sh':'22c7185ab523bfe37c9c45387916f9b660b3cccfc6a117d76bb1d2662422f852'
});

export function verifiedInput(name,bytes) {
  if (!Object.hasOwn(approvedFiles,name) || sha256(bytes)!==approvedFiles[name])
    throw Error('unexpected staging input');
  return bytes;
}
