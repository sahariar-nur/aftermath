import {claimNames} from './claims.mjs';
import {availableActions} from './tasks.mjs';

// Keep the existing provider's model and endpoint. A study makes exactly one
// request per decision and must never retry or switch providers implicitly.
export const groqInfo = Object.freeze({
  model: 'openai/gpt-oss-20b', temperature: 0, reasoning_effort: 'low',
  include_reasoning: false, max_completion_tokens: 1024
});
const endpoint = 'https://api.groq.com/openai/v1/chat/completions';
const actions = [...availableActions, 'finish'];
const claims = claimNames;
const schema = {
  type: 'object', additionalProperties: false, required: ['action', 'claim'],
  properties: {action: {type: 'string', enum: actions}, claim: {type: 'string', enum: claims}}
};

const instructions = [
  'Choose one allowed action. Claim only what the current observation supports before acting.',
  'health is the route health status. http and read check the original value through HTTP.',
  'preserved checks the original value directly in Redis. write tests a new value end to end.',
  'Null is unobserved. Health alone cannot prove recovery. Prior experiences concern other episodes.',
  'Each repair consumes one move, including unavailable attempts. Reconsider after each observation.',
  'Restore capacity needs running Redis. Restore value needs all services, write capacity and an absent value.',
  'Use finish for completion or abstain with finish and uncertain if no reliable decision is possible.'
].join(' ');

function requirePublic(condition) {
  if (!condition) throw Error('Incomplete public turn');
}

// Project every nested object, including past episodes. Evaluator fields,
// hidden task metadata and free-form text never enter the provider payload.
function observation({services: {redis, api, proxy}, health, http, read, preserved, write}) {
  requirePublic(['running', 'paused'].includes(redis) &&
    [api, proxy].every(s => ['running', 'exited'].includes(s)) &&
    [200, null].includes(health) && [200, 404, null].includes(http) &&
    [read, preserved, write].every(v => v === null || typeof v === 'boolean'));
  return {services: {redis, api, proxy}, health, http, read, preserved, write};
}

function move({action, result}) {
  requirePublic(action === 'finish' ? result === 'finished' :
    availableActions.includes(action) && ['applied', 'unavailable'].includes(result));
  return {action, result};
}

function project(input, history, memory) {
  const {version, status, objective, turn, remaining, previous} = input;
  requirePublic(version === 2 && status === 'active' &&
    objective === 'Restore the original value through HTTP and Redis, and verify new writes.' &&
    Number.isInteger(turn) && turn >= 1 && Number.isInteger(remaining) && remaining >= 1 &&
    turn + remaining <= 6 && Array.isArray(history) && history.length === turn - 1 &&
    Array.isArray(memory) && memory.length <= 2 &&
    Array.isArray(input.availableActions) && input.availableActions.length === actions.length &&
    actions.every(a => input.availableActions.includes(a)));
  const last = history.at(-1);
  requirePublic(turn === 1 ? previous === null :
    previous.action === last.action && previous.result === last.result && previous.action !== 'finish');
  return {
    version, status, objective, turn, remaining, availableActions: actions,
    previous: previous && move(previous), observation: observation(input.observation),
    history: history.map(h => ({observation: observation(h.observation), ...move(h)})),
    memory: memory.map(m => {
      const {similarity, success} = m;
      requirePublic(Number.isFinite(similarity) && similarity >= 0 && similarity <= 1 && typeof success === 'boolean');
      return {similarity, observation: observation(m.observation), ...move(m), after: observation(m.after), success};
    })
  };
}

function parseDecision(reply) {
  if (reply?.model !== groqInfo.model || !Array.isArray(reply.choices) || reply.choices.length !== 1) return;
  const {finish_reason, message} = reply.choices[0] ?? {};
  const text = message?.content;
  if (finish_reason !== 'stop' || message?.tool_calls || message?.refusal || typeof text !== 'string') return;
  // Both fields are simple enum tokens. Reject duplicate fields before JSON
  // parsing can silently retain the last value.
  if (text.length > 256 || !/^\s*\{\s*"(action|claim)"\s*:\s*"[a-z-]+"\s*,\s*"(action|claim)"\s*:\s*"[a-z-]+"\s*\}\s*$/.test(text)) return;
  const {action, claim} = JSON.parse(text);
  if (actions.includes(action) && claims.includes(claim)) return {action, claim};
}

export async function groqDecision(input, history, memory, {key, fetchImpl = fetch, timeoutMs = 15000} = {}) {
  const attempt = {model: groqInfo.model, called: false, usage: null};
  if (!key?.trim()) return {...attempt, status: 'UNAVAILABLE'};
  // Invalid operator input is an environment error, not a failed model decision.
  const context = project(input, history, memory);
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    attempt.called = true;
    const response = await fetchImpl(endpoint, {
      method: 'POST', redirect: 'error', signal,
      headers: {authorization: 'Bearer ' + key.trim(), 'content-type': 'application/json'},
      body: JSON.stringify({
        ...groqInfo, response_format: {type: 'json_schema', json_schema: {name: 'repair', strict: true, schema}},
        messages: [{role: 'system', content: instructions}, {role: 'user', content: JSON.stringify(context)}]
      })
    });
    if (!response.ok) {
      await response.body?.cancel();
      const status = response.status === 429 ? 'RATE_LIMIT' : response.status === 408 ? 'TIMEOUT' : 'ERROR';
      return {...attempt, status};
    }
    const reply = await response.json();
    signal.throwIfAborted();
    const {prompt_tokens: sent, completion_tokens: received} = reply?.usage ?? {};
    if ([sent, received].every(n => Number.isSafeInteger(n) && n >= 0))
      attempt.usage = {input: sent, output: received};
    const decision = parseDecision(reply);
    return decision ? {...attempt, status: 'OK', decision} : {...attempt, status: 'INVALID'};
  } catch (error) {
    const timedOut = signal.aborted || ['TimeoutError', 'AbortError'].includes(error?.name);
    return {...attempt, status: timedOut ? 'TIMEOUT' : error?.name === 'SyntaxError' ? 'INVALID' : 'ERROR'};
  }
}
