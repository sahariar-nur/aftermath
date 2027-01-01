import {claimNames} from './claims.mjs';
import {groqInfo} from './groq.mjs';
import {availableActions} from './tasks.mjs';

const prefix = 'MODEL_REQUEST ';
const failure = () => Error('MODEL_BRIDGE_FAILED');
const count = n => Number.isSafeInteger(n) && n >= 0;

// The provider stays on the operator. Only allowlisted decisions and usage
// counters can travel back, even when a callback includes extra information.
function project({model, status, called, usage, decision}) {
  if (model !== groqInfo.model || typeof called !== 'boolean' || called === (status === 'UNAVAILABLE') ||
      !['OK','INVALID','TIMEOUT','RATE_LIMIT','UNAVAILABLE','ERROR'].includes(status)) throw failure();
  if (usage !== null && !(count(usage?.input) && count(usage?.output))) throw failure();
  const result = {model, status, called, usage: usage && {input: usage.input, output: usage.output}};
  if (status === 'OK') {
    const {action, claim} = decision;
    if (![...availableActions, 'finish'].includes(action) ||
        !claimNames.includes(claim)) throw failure();
    result.decision = {action, claim};
  }
  return result;
}

// Bash consumes the complete approved command group before its child reads
// responses. Requests share stdout with the existing evidence and phase lines.
export function feed(child, script, onModel) {
  if (!onModel) {
    child.stdin.end(script);
    return () => true;
  }
  let sequence = 0, timer, failed = false, fragment = '';
  function stop() {
    failed = true;
    clearTimeout(timer);
    if (!child.stdin.destroyed) child.stdin.end();
  }
  async function request(line) {
    try {
      if (timer || line.length > 16384) throw failure();
      const payload = JSON.parse(line.slice(prefix.length));
      if (payload.sequence !== ++sequence) throw failure();
      timer = setTimeout(stop, 20000);
      const reply = project(await onModel(payload));
      if (failed) return;
      clearTimeout(timer);
      timer = undefined;
      const bytes = Buffer.from(JSON.stringify({sequence, reply}));
      child.stdin.write(bytes.toString('base64') + '\n');
    } catch { stop(); }
  }
  child.stdout.on('data', chunk => {
    const parts = (fragment + chunk).split('\n');
    fragment = parts.pop();
    for (const line of parts) {
      if (!failed && line.startsWith(prefix)) void request(line);
    }
  });
  child.stdout.once('end', () => {
    if (timer || fragment.startsWith(prefix)) stop();
  });
  child.stdin.write(script);
  return () => !failed && !timer;
}

// One request in flight per study. Losing framing or connectivity invalidates
// the turn. Never convert transport errors into decisions or retry a request.
export function createRequester({input = process.stdin, output = process.stdout, timeoutMs = 25000} = {}) {
  let sequence = 0, pending, closed = false, fragment = '';
  function close() {
    if (closed) return;
    closed = true;
    input.off('data', receive).off('end', close).off('error', close).pause();
    clearTimeout(pending?.timer);
    pending?.reject(failure());
    pending = undefined;
  }
  function receive(chunk) {
    try {
      fragment += chunk;
      if (!pending || fragment.length > 2048) throw failure();
      if (!fragment.includes('\n')) return;
      if (!/^[A-Za-z0-9+/]+={0,2}\r?\n$/.test(fragment)) throw failure();
      const packet = JSON.parse(Buffer.from(fragment, 'base64').toString('utf8'));
      if (packet.sequence !== sequence) throw failure();
      pending.resolve(project(packet.reply));
      clearTimeout(pending.timer);
      pending = undefined;
      fragment = '';
    } catch { close(); }
  }
  input.on('data', receive).once('end', close).once('error', close);
  function ask(payload) {
    return new Promise((resolve, reject) => {
      if (closed || pending) return reject(failure());
      pending = {resolve, reject, timer: setTimeout(close, timeoutMs)};
      try {
        const line = prefix + JSON.stringify({...payload, sequence: ++sequence});
        if (line.length > 16384) throw failure();
        output.write(line + '\n');
      } catch { close(); }
    });
  }
  return {ask, close};
}
