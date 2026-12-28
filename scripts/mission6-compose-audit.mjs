import { readRegular, store as storeBytes } from '../dist/storage.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile); const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const args = process.argv.slice(2); const fixtureIndex = args.indexOf('--fixture'); const runIndex = args.indexOf('--run-id'); const fixture = path.resolve(fixtureIndex >= 0 ? args[fixtureIndex + 1] : path.join(root, 'fixtures', 'docker-multi-container-demo')); const runId = runIndex >= 0 ? (args[runIndex + 1] || randomUUID()) : randomUUID(); const output = path.join(root, 'artifacts', 'mission-006', 'second-compose', runId); const composeFile = path.join(fixture, 'docker-compose.yml'); const record = { schemaVersion: 1, mission: '006', runId, fixture, createdAt: new Date().toISOString(), externalOperations: false };
if (fixture !== path.join(root, 'fixtures','docker-multi-container-demo') || !/^[a-zA-Z0-9_-]{1,80}$/.test(runId)) throw Error('invalid fixture or run ID');
const identityFile = path.join(output, 'identity.json'); try { await access(identityFile); console.error(JSON.stringify({ status: 'BLOCKED', reason: 'run evidence already exists; refusing to overwrite', runId, evidence: path.relative(root, identityFile) })); process.exit(2); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
try {
  await access(path.join(fixture, 'LICENSE')); await access(composeFile); await access(path.join(fixture, '.git'));
  const [commit, remote, license, compose] = await Promise.all([exec('git', ['-C', fixture, 'rev-parse', 'HEAD']), exec('git', ['-C', fixture, 'remote', 'get-url', 'origin']), readRegular(path.join(fixture, 'LICENSE')).then(b => b.toString('utf8')), readRegular(composeFile).then(b => b.toString('utf8'))]);
  if (commit.stdout.trim() !== '58527d51b06e089e398b3a131b097d66f864f9af' ||
      remote.stdout.trim().replace(/\.git$/, '') !== 'https://github.com/ArtemRivnyi/docker-multi-container-demo' ||
      !license.includes('MIT License')) throw Error('fixture identity mismatch');
  await exec('git', ['-C', fixture, 'diff', '--exit-code', '--quiet', 'HEAD', '--', 'LICENSE','api','docker-compose.yml']);
  record.fixtureCommit = commit.stdout.trim(); record.remote = remote.stdout.trim(); record.license = license.match(/MIT License/i) ? 'MIT' : 'unclassified'; record.composeFile = 'docker-compose.yml'; const serviceSection = compose.split(/^networks:\s*$/m)[0]; record.services = [...serviceSection.matchAll(/^  ([a-zA-Z0-9_-]+):\s*$/gm)].map(item => item[1]).filter(name => name !== 'services'); record.namedVolumes = [...compose.matchAll(/^\s+-\s+([a-zA-Z0-9_-]+):\/[^\n]+$/gm)].map(item => item[1]); record.hostPorts = [...compose.matchAll(/-\s+"?(\d+):\d+"?/g)].map(item => item[1]); record.safetyFindings = ['source compose defines fixed host ports and a read-only Docker socket mount; execution requires an isolated override and explicit approval'];
  await storeBytes(path.join(output, 'identity.json'), Buffer.from(JSON.stringify(record, null, 2))); console.log(JSON.stringify({ status: 'PASS', mode: 'READ_ONLY_IDENTITY', evidence: path.relative(root, path.join(output, 'identity.json')), record }, null, 2));
} catch (error) { record.status = 'BLOCKED'; record.error = error.message; if (error?.code !== 'EEXIST') await storeBytes(identityFile, Buffer.from(JSON.stringify(record, null, 2))); console.error(JSON.stringify({ status: 'BLOCKED', error: error.message, evidence: path.relative(root, identityFile) })); process.exitCode = 2; }
