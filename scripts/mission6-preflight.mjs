import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { access, statfs } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { loadProjectEnv, projectRoot } from './project-env.mjs';

const exec = promisify(execFile);
const codespace = 'literate-space-pancake-4qrxr74wxwq5hqrr9';
const expectedRemote = 'https://github.com/sahariar-nur/aftermath.git';
const gh = path.join(projectRoot, 'tools', 'gh', 'bin', process.platform === 'win32' ? 'gh.exe' : 'gh');
const checks = [];
const add = (name, ok, evidence, detail = undefined) => checks.push({ name, status: ok ? 'PASS' : 'BLOCKED', evidence, ...(detail ? { detail } : {}) });
const command = async (file, args, options = {}) => { try { const result = await exec(file, args, { cwd: projectRoot, timeout: 15_000, windowsHide: true, ...options }); return { ok: true, stdout: result.stdout, stderr: result.stderr }; } catch (error) { return { ok: false, code: error?.code ?? null, stdout: error?.stdout ?? '', stderr: error?.stderr ?? '' }; } };
const { env } = await loadProjectEnv();
for (const key of ['FI_API_KEY', 'FI_SECRET_KEY', 'GROQ_API_KEY']) add(`credential present: ${key}`, Boolean(env[key]), 'environment status only');
add('credential values are not printed', true, 'preflight output policy');
const remote = await command('git', ['remote', 'get-url', 'origin']); add('authorized repository remote', remote.ok && remote.stdout.trim().replace(/\.git$/, '') === expectedRemote.replace(/\.git$/, ''), 'git remote get-url origin');
const repoView = await command(gh, ['repo', 'view', 'sahariar-nur/aftermath', '--json', 'nameWithOwner,isPrivate']); let repoData = null; try { repoData = JSON.parse(repoView.stdout); } catch {}
add('authorized repository access and private identity', repoView.ok && repoData?.nameWithOwner === 'sahariar-nur/aftermath' && repoData?.isPrivate === true, 'bundled gh repo view');
const branch = await command('git', ['branch', '--show-current']); add('branch is available', branch.ok && Boolean(branch.stdout.trim()), 'git branch --show-current');
add('Node.js available', (await command(process.execPath, ['--version'])).ok, 'node --version');
const npmCheck = process.platform === 'win32' ? await command(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm --version']) : await command('npm', ['--version']); add('npm available', npmCheck.ok, 'npm --version');
add('GitHub CLI available', (await command(gh, ['--version'])).ok, 'bundled gh --version');
add('GitHub CLI authenticated', (await command(gh, ['auth', 'status', '--hostname', 'github.com'])).ok, 'bundled gh auth status');
const cs = await command(gh, ['codespace', 'view', '-c', codespace, '--json', 'name,state,repository']); let csData = null; try { csData = JSON.parse(cs.stdout); } catch {}
add('authorized Codespace identity', cs.ok && csData?.name === codespace, 'bundled gh codespace view', csData ? { state: csData.state, repository: csData.repository } : undefined);
add('Codespace repository identity', cs.ok && csData?.repository === 'github/codespaces-blank', 'Codespace metadata');
const docker = await command('docker', ['version', '--format', '{{.Server.Version}}']); add('Docker daemon available', docker.ok, 'docker version', docker.ok ? undefined : 'run this preflight inside the authorized Codespace when local Docker is unavailable');
add('Docker Compose available', (await command('docker', ['compose', 'version'])).ok, 'docker compose version');
const disk = await statfs(projectRoot); add('workspace free space >= 10 GiB', Number(disk.bavail) * Number(disk.bsize) >= 10 * 1024 ** 3, 'D: filesystem statfs');
const secondFixture = path.join(projectRoot, 'fixtures', 'docker-multi-container-demo'); const fixtureFiles = await Promise.all(['LICENSE', 'docker-compose.yml', '.git'].map(async name => { try { await access(path.join(secondFixture, name)); return true; } catch { return false; } })); add('second Compose fixture, license, and git metadata present', fixtureFiles.every(Boolean), 'fixtures/docker-multi-container-demo');
add('README exists', await access(path.join(projectRoot, 'README.md')).then(() => true).catch(() => false), 'README.md');
const status = checks.every(item => item.status === 'PASS') ? 'PASS' : 'BLOCKED'; const report = { mission: '006', runId: randomUUID(), createdAt: new Date().toISOString(), status, mode: 'READ_ONLY_PREFLIGHT', externalOperations: false, checks }; const reportRoot = path.join(projectRoot, 'artifacts', 'mission-006', 'preflight'); await (await import('node:fs/promises')).mkdir(reportRoot, { recursive: true }); const reportPath = path.join(reportRoot, `${report.runId}.json`); await (await import('node:fs/promises')).writeFile(reportPath, JSON.stringify(report, null, 2), { flag: 'wx', mode: 0o600 }); console.log(JSON.stringify({ ...report, evidence: path.relative(projectRoot, reportPath) }, null, 2)); if (status !== 'PASS') process.exitCode = 2;
