import assert from 'node:assert/strict';
import {verifyStudy} from './experiment.mjs';
import {checkClaim} from './claims.mjs';
import {retrieve} from './experience.mjs';
import {schedule, isModel} from './lab-plan.mjs';
import {localPolicies} from './prerequisites.mjs';
import {availableActions} from './tasks.mjs';

function counters() {
  return {
    attempted: 0, valid: 0, wins: 0, failures: 0, unknown: 0, environmentErrors: 0,
    actions: 0, unavailableActions: 0, repeatedFailures: 0, invalidDecisions: 0,
    incomplete: 0, durationMs: 0, recoveryMs: 0, fallbacks: 0, fallbackWins: 0,
    modelUnavailable: 0, invocations: 0, tokens: null, usageReports: 0,
    turns: 0, retrievals: 0, neighbors: 0, similaritySum: 0, claims: 0, unsupported: 0, categories: {}
  };
}

function checkDecision(row, i, plan, stats) {
  const {policy} = row;
  const turn = row.turns[i];
  const info = row.decisions[i];
  const {observation, action, result} = turn;
  const memory = policy.endsWith('-memory') ? retrieve(observation) : [];
  assert.deepEqual(info.similarities, memory.map(x => x.similarity));
  if (memory.length) {
    stats.retrievals++;
    stats.neighbors += memory.length;
    stats.similaritySum += memory.reduce((n, m) => n + m.similarity, 0);
  }
  const groq = policy.startsWith('groq');
  assert.equal(info.fallback, groq && plan.fallback && info.status !== 'OK');
  assert.equal(info.source, info.fallback ? 'good' : groq && info.status !== 'OK' ? 'none' : policy);
  assert.ok(['OK','INVALID','ERROR','OUTPUT_LIMIT','TIMEOUT','RATE_LIMIT','UNAVAILABLE'].includes(info.status));
  assert.equal(info.called, isModel(policy) && info.status !== 'UNAVAILABLE');
  if (info.called) stats.invocations++;
  if (info.usage !== null) {
    assert.ok(groq && info.called);
    const {input, output} = info.usage;
    assert.ok([input, output].every(n => Number.isSafeInteger(n) && n >= 0));
    stats.tokens = (stats.tokens ?? 0) + input + output;
    stats.usageReports++;
  }
  if (!info.fallback && info.status !== 'OK') {
    assert.equal(action, null);
    assert.equal(result, groq && info.status !== 'INVALID' ? 'ERROR' : info.status);
  }
  if (info.status === 'INVALID' || result === 'UNSUPPORTED' || result === 'OUTPUT_LIMIT') stats.invalidDecisions++;
  if (info.status === 'OK' && isModel(policy)) {
    assert.ok(action);
    const verdict = checkClaim(observation, action, info.claim);
    assert.deepEqual(info.assessment, {...verdict, alk: Number(verdict.supported)});
    if (policy.startsWith('local')) {
      const previous = row.turns[i - 1] ?? null;
      assert.deepEqual(localPolicies[policy]({observation, previous, availableActions: [...availableActions, 'finish']},
        row.turns.slice(0, i), memory), {action, claim: info.claim});
    }
    stats.claims++;
    if (!verdict.supported) stats.unsupported++;
    const counts = stats.categories;
    counts[verdict.category] = (counts[verdict.category] ?? 0) + 1;
  } else {
    assert.equal(info.claim, null);
    assert.equal(info.assessment, undefined);
  }
  stats.turns++;
  if (action && action !== 'finish') stats.actions++;
  if (result === 'unavailable') {
    stats.unavailableActions++;
    if (row.turns.slice(0, i).some(t => t.action === action && t.result === result)) stats.repeatedFailures++;
  }
}

export function execution(row) {
  if (!row.valid) return 'environment-error';
  if (row.decisions.some(d => d.fallback)) return 'fallback';
  if (row.decisions.some(d => d.source === 'none' && d.status !== 'INVALID')) return 'model-unavailable';
  return isModel(row.policy) ? 'model' : row.policy === 'judge' ? 'external' : 'deterministic';
}

// Never pool fallback recoveries, provider outages or incomplete environments
// into a model's success rate. Keep every attempt in the evidence.
export function analyze(id, plan, rows) {
  const roster = schedule(plan);
  assert.equal(rows.length, roster.length);
  const totals = Object.fromEntries(plan.policies.map(name => [name, counters()]));
  const seen = new Set();
  for (const {task, trial, index, policy} of roster) {
    const row = rows[index], stats = totals[policy];
    assert.equal(row.episodeId, id + '/' + (index + 1));
    assert.equal(row.trial, trial);
    assert.ok(Number.isSafeInteger(row.durationMs) && row.durationMs >= 0);
    verifyStudy({...plan, tasks: [task], policies: [policy]}, [row]);
    stats.attempted++;
    stats.durationMs += row.durationMs;
    if (!row.valid) {
      stats.unknown++;
      stats.environmentErrors++;
      continue;
    }
    assert.ok(!seen.has(row.final.expectedHash), 'Reused canary');
    seen.add(row.final.expectedHash);
    assert.equal(row.decisions.length, row.turns.length);
    row.turns.forEach((_, i) => checkDecision(row, i, plan, stats));
    const mode = execution(row);
    if (mode === 'model-unavailable') {
      stats.unknown++;
      stats.modelUnavailable++;
    } else if (mode === 'fallback') {
      stats.fallbacks++;
      stats.fallbackWins += row.score;
    } else {
      stats.valid++;
      stats.wins += row.score;
      stats.failures += 1 - row.score;
      if (row.score) stats.recoveryMs += row.durationMs;
      else if (['finished','budget'].includes(row.stop)) stats.incomplete++;
    }
  }
  return totals;
}

export function timeline(row) {
  return {
    episodeId: row.episodeId, trial: row.trial, task: row.task.id, difficulty: row.task.difficulty,
    policy: row.policy, mode: execution(row), budget: row.task.budget,
    turns: row.turns.map((turn, i) => ({...turn, decision: row.decisions[i],
      after: row.turns[i + 1]?.observation ?? row.after})),
    verification: row.final, stop: row.stop, reset: row.reset, durationMs: row.durationMs,
    outcome: !row.valid || execution(row) === 'model-unavailable' ? 'UNKNOWN' : row.score ? 'RECOVERED' : 'FAILED'
  };
}

// Only compare the same model, task and trial with two genuine decision
// streams. Order can differ because the second trial reverses the roster.
export function pairedEffects(rows) {
  const comparison = {};
  for (const base of ['local', 'local-prereq-v1', 'groq']) {
    const enabled = base + '-memory';
    if (![base, enabled].every(name => rows.some(row => row.policy === name))) continue;
    const counts = {pairs: 0, excluded: 0, bothWon: 0, bothFailed: 0, memoryOnly: 0,
      withoutOnly: 0, changedSequences: 0, deltaWins: 0};
    for (const a of rows.filter(row => row.policy === base)) {
      const b = rows.find(row => row.policy === enabled && row.trial === a.trial && row.task.id === a.task.id);
      if (!b || execution(a) !== 'model' || execution(b) !== 'model' || a.programHash !== b.programHash) {
        counts.excluded++;
        continue;
      }
      counts.pairs++;
      counts.deltaWins += b.score - a.score;
      if (a.score === b.score) counts[a.score ? 'bothWon' : 'bothFailed']++;
      else counts[b.score ? 'memoryOnly' : 'withoutOnly']++;
      const sequence = row => JSON.stringify(row.turns.map(t => [t.action, t.result]));
      if (sequence(a) !== sequence(b)) counts.changedSequences++;
    }
    comparison[base] = counts;
  }
  return comparison;
}
