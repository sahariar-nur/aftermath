import childProcess from 'node:child_process';
import {resolve} from 'node:path';

const outputLimit = 4096;
const rejected = policyStatus => ({proposal: null, policyStatus});
const infrastructure = () => new Error('JUDGE_INFRASTRUCTURE');

function decode(result, field, withClaim) {
  if (result.error?.code === 'ETIMEDOUT') return rejected('TIMEOUT');
  if (result.error?.code === 'ENOBUFS') return rejected('OUTPUT_LIMIT');
  if (result.error || result.signal || !Number.isInteger(result.status)) throw infrastructure();
  if (result.status !== 0) return rejected('ERROR');
  if (result.stdout.length + result.stderr.length > outputLimit) return rejected('OUTPUT_LIMIT');
  try {
    const text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(result.stdout);
    if (withClaim) {
      // Only the bundled model uses this fixed, ordered two-field wire format.
      const match = /^\{"action":"([a-z-]+)","claim":"(service-down|missing|write-blocked|incomplete|recovered|uncertain)"\}$/.exec(text.trim());
      return match ? {policyStatus:'OK', proposal:{action:match[1]}, claim:match[2]} : rejected('INVALID');
    }
    // Parse only the value so duplicate keys cannot silently overwrite a decision.
    const match = /^[ \t\r\n]*\{[ \t\r\n]*"(plan|action)"[ \t\r\n]*:([\s\S]*)\}[ \t\r\n]*$/.exec(text);
    if (match?.[1] !== field) return rejected('INVALID');
    const value = JSON.parse(match[2]);
    // The episode enforces the action vocabulary, budget and current state.
    if (field === 'action' ? typeof value === 'string' && value.length > 0 :
        Array.isArray(value) && value.length <= 3 && value.every(step => typeof step === 'string')) {
      return {proposal: {[field]: value}, policyStatus: 'OK'};
    }
  } catch {
    // Raw output is untrusted and must not appear in diagnostics.
  }
  return rejected('INVALID');
}

function serviceStates(observation) {
  const {redis, api, proxy} = observation?.services ?? {};
  if (!['running', 'paused'].includes(redis) || !['running', 'exited'].includes(api) ||
      !['running', 'exited'].includes(proxy)) throw infrastructure();
  return {redis, api, proxy};
}

export function runJudge(source, observation) {
  return run(source, {services: serviceStates(observation)}, 'plan');
}

// Project the public fields again at the isolation boundary. Neither a task
// specification nor evaluator receipts belong in the policy's arguments.
export function runTurn(source, input, withClaim = false) {
  const {version, objective, status, turn, remaining, availableActions, previous, observation} = input ?? {};
  const services = serviceStates(observation);
  const {health, http, read, preserved, write} = observation;
  if (version !== 2 || status !== 'active' || typeof objective !== 'string' ||
      !Number.isInteger(turn) || turn < 1 || !Number.isInteger(remaining) || remaining < 1 ||
      !Array.isArray(availableActions) || !availableActions.includes('finish') ||
      !availableActions.every(action => typeof action === 'string') ||
      (turn === 1 ? previous !== null : !availableActions.includes(previous?.action) ||
        !['applied', 'unavailable'].includes(previous?.result)) ||
      ![health, http].every(value => value === null || Number.isInteger(value)) ||
      ![read, preserved, write].every(value => value === null || typeof value === 'boolean')) {
    throw infrastructure();
  }
  return run(source, {
    version, objective, status, turn, remaining, availableActions,
    previous: previous && {action: previous.action, result: previous.result},
    observation: {services, health, http, read, preserved, write}
  }, 'action', withClaim);
}

function run(source, observation, field, withClaim) {
  const {ARENA_ID: project, JUDGE_IMAGE: image} = process.env;
  if (!/^af-[a-f0-9-]{36}$/.test(project) || !/^sha256:[a-f0-9]{64}$/.test(image)) {
    throw infrastructure();
  }
  if (typeof source !== 'string' || !source.length || Buffer.byteLength(source) > 16384) {
    return rejected('INVALID');
  }
  const input = JSON.stringify(observation);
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
    const result = docker(['start', '-ai', id], source);
    if (field === 'action' && result.error?.code === 'ETIMEDOUT') {
      // A stalled daemon is not evidence that the policy used its time.
      const format = '{{.State.Status}}|{{.State.StartedAt}}|{{.State.Error}}';
      const [status, started, error] = docker(['inspect', '--format', format, id]).stdout.toString().trim().split('|');
      if (status !== 'running' || error !== '' || !(Date.now() - Date.parse(started) >= 4500))
        throw infrastructure();
    }
    if (field === 'action' && !result.error && result.status !== 0) {
      // A failed attach/start is not a policy error. Require a matching
      // process exit in the worker before charging a non-zero exit.
      const format = '{{.State.Status}}|{{.State.ExitCode}}|{{.State.Error}}';
      if (docker(['inspect', '--format', format, id]).stdout.toString().trim() !==
          'exited|' + result.status + '|') throw infrastructure();
    }
    return decode(result, field, withClaim);
  } finally {
    // Killing the attached CLI does not guarantee that the container stopped.
    docker(['rm', '-f', id]);
  }
}
