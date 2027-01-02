import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {play} from './interactive.mjs';
import {runTurn} from './worker.mjs';
import {sources} from './interactive-policies.mjs';
import {programFor} from './prerequisites.mjs';
import {retrieve} from './experience.mjs';
import {gradeClaim} from './claims.mjs';

export async function invoke({plan, entry, input, history, judge, ask, worker = runTurn}) {
  const name = entry.policy;
  const memory = name.endsWith('-memory') ? retrieve(input.observation) : [];
  const info = {source: name, called: false, usage: null, fallback: false, claim: null,
    similarities: memory.map(item => item.similarity)};
  let reply;
  if (name.startsWith('groq')) {
    const attempt = await ask({index: entry.index, input, history, memory});
    Object.assign(info, {called: attempt.called, usage: attempt.usage, status: attempt.status});
    if (attempt.status === 'OK') {
      const {action, claim} = attempt.decision;
      reply = {policyStatus: 'OK', proposal: {action}, claim};
    } else if (plan.fallback) {
      info.source = 'good';
      info.fallback = true;
      reply = worker(sources.good, input);
    } else {
      info.source = 'none';
      // Stop without a mutation. Provider outages are excluded from ability estimates.
      reply = {policyStatus: attempt.status === 'INVALID' ? 'INVALID' : 'ERROR', proposal: null};
    }
  } else if (name.startsWith('local')) {
    reply = worker(programFor(name, history, memory), input, true);
    info.called = true;
  } else reply = worker(name === 'judge' ? judge : sources[name], input);
  info.status ??= reply.policyStatus;
  info.claim = reply.claim ?? null;
  return {reply, info};
}

export async function runEpisode({plan, entry, fixture, runId, signal, ...dependencies}) {
  const {policy, task, index, trial} = entry;
  const started = performance.now();
  const decisions = [];
  const row = await play(task, policy, fixture, async (input, prior) => {
    const history = prior.map(({observation, action, result}) => ({observation, action, result}));
    const {reply, info} = await invoke({plan, entry, input, history, ...dependencies});
    decisions.push(info);
    return reply;
  }, signal);
  const durationMs = Math.round(performance.now() - started);
  const record = {...row, trial, episodeId: runId + '/' + (index + 1), programHash: plan.hashes[policy],
    durationMs, decisions};
  for (const [i, info] of decisions.entries()) {
    if (info.claim) {
      const {observation, action} = row.turns[i];
      info.assessment = await gradeClaim(observation, action, info.claim);
    }
  }
  return record;
}
