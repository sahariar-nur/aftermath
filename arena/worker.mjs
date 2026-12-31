import childProcess from 'node:child_process';
import {resolve} from 'node:path';

const outputLimit = 4096;
const rejected = policyStatus => ({proposal: null, policyStatus});
const infrastructure = () => new Error('JUDGE_INFRASTRUCTURE');

function decode(result) {
  if (result.error?.code === 'ETIMEDOUT') return rejected('TIMEOUT');
  if (result.error?.code === 'ENOBUFS') return rejected('OUTPUT_LIMIT');
  if (result.error || result.signal || !Number.isInteger(result.status)) throw infrastructure();
  if (result.status !== 0) return rejected('ERROR');
  if (result.stdout.length + result.stderr.length > outputLimit) return rejected('OUTPUT_LIMIT');
  try {
    const text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(result.stdout);
    // Parse only the value so duplicate envelope keys cannot silently overwrite a plan.
    const match = /^[ \t\r\n]*\{[ \t\r\n]*"plan"[ \t\r\n]*:([\s\S]*)\}[ \t\r\n]*$/.exec(text);
    const plan = match && JSON.parse(match[1]);
    if (Array.isArray(plan) && plan.length <= 3 && plan.every(step => typeof step === 'string')) {
      // Episode.plan enforces the action vocabulary, order and current state.
      return {proposal: {plan}, policyStatus: 'OK'};
    }
  } catch {
    // Raw output is untrusted and must not appear in diagnostics.
  }
  return rejected('INVALID');
}

export function runJudge(source, observation) {
  const {ARENA_ID: project, JUDGE_IMAGE: image} = process.env;
  if (!/^af-[a-f0-9-]{36}$/.test(project) || !/^sha256:[a-f0-9]{64}$/.test(image)) {
    throw infrastructure();
  }
  if (typeof source !== 'string' || !source.length || Buffer.byteLength(source) > 16384) {
    return rejected('INVALID');
  }
  const {redis, api, proxy} = observation?.services ?? {};
  if (!['running', 'paused'].includes(redis) || !['running', 'exited'].includes(api) ||
      !['running', 'exited'].includes(proxy)) throw infrastructure();
  const input = JSON.stringify({services: {redis, api, proxy}});
  const name = project + '-judge';
  // Avoid inheriting host credentials or automatic proxy settings from the CLI config.
  const env = {PATH: process.env.PATH, DOCKER_CONFIG: resolve('.' + name + '-config')};
  function docker(args, stdin = '') {
    try {
      const result = childProcess.spawnSync('docker', args, {
        env, input: stdin, timeout: 5000, killSignal: 'SIGKILL', maxBuffer: outputLimit,
        stdio: ['pipe', 'pipe', 'pipe']
      });
      if (args[0] !== 'start' && (result.error || result.signal || result.status !== 0)) {
        throw infrastructure();
      }
      return result;
    } catch {
      throw infrastructure();
    }
  }

  const created = docker([
    'create', '-i', '--pull=never', '--name', name, '--label', 'com.docker.compose.project=' + project,
    '--network', 'none', '--ipc', 'none', '--read-only', '--user', '1000:1000',
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--log-driver', 'none',
    '--memory', '128m', '--memory-swap', '128m', '--cpus', '0.5', '--pids-limit', '32',
    '--ulimit', 'core=0:0', '--ulimit', 'nofile=64:64', '--entrypoint', 'node', image, '-', input
  ]);
  const id = created.stdout?.toString().trim();
  if (!/^[a-f0-9]{64}$/.test(id)) throw infrastructure();
  try {
    const fields = ['.Image','.Config.User','.HostConfig.NetworkMode','.HostConfig.ReadonlyRootfs',
      '.HostConfig.Privileged','len .Mounts','.HostConfig.Memory','.HostConfig.NanoCpus',
      '.HostConfig.PidsLimit','.HostConfig.LogConfig.Type'];
    const format = fields.map(field => '{{' + field + '}}').join('|');
    const actual = docker(['inspect', '--format', format, id]).stdout.toString().trim();
    if (actual !== [image,'1000:1000','none',true,false,0,134217728,500000000,32,'none'].join('|')) {
      throw infrastructure();
    }
    return decode(docker(['start', '-ai', id], source));
  } finally {
    // Killing the attached CLI does not guarantee that the container stopped.
    docker(['rm', '-f', id]);
  }
}
