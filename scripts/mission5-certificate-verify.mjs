import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { verifyMission5Certificate } from '../dist/mission5-certificate.js';
import { loadProjectEnv } from './project-env.mjs';

const exec = promisify(execFile);
const file = process.argv[2];
const expectedFile = process.argv[3];
if (!file) { console.error('usage: node scripts/mission5-certificate-verify.mjs <certificate.json> [expected-bindings.json]'); process.exit(2); }
const { env } = await loadProjectEnv();
if (!env.MISSION5_CERTIFICATE_KEY) { console.log(JSON.stringify({ status: 'BLOCKED', reason: 'MISSION5_CERTIFICATE_KEY is not configured' })); process.exit(2); }
const certificate = JSON.parse(await readFile(file, 'utf8'));
const currentCommit = (await exec('git', ['rev-parse', 'HEAD'])).stdout.trim();
const expected = expectedFile ? JSON.parse(await readFile(expectedFile, 'utf8')) : { runId: certificate.runId, commit: currentCommit, planHash: certificate.planHash, mutationManifestHash: certificate.mutationManifestHash };
const result = verifyMission5Certificate(certificate, env.MISSION5_CERTIFICATE_KEY, expected);
console.log(JSON.stringify({ status: result.ok ? 'PASS' : 'FAIL', errors: result.errors }, null, 2));
if (!result.ok) process.exitCode = 1;
