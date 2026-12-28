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
