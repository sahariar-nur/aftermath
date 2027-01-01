import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {verifyStudy} from './experiment.mjs';

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function snapshot({source, episodes}) {
  const version = createHash('sha256').update(JSON.stringify({source, episodes})).digest('hex');
  return freeze({version, source, episodes});
}

// Reproduce the local inspection checks before accepting historical evidence.
// Local consistency does not authenticate an unknown source of evidence.
export function verifyHistory(report, result, plan) {
  assert.match(plan.id, /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
  assert.match(plan.commit, /^[a-f0-9]{40}$/);
  assert.match(plan.planHash, /^sha256:[a-f0-9]{64}$/);
  for (const record of [report, result]) {
    assert.equal(record.id, plan.id);
    assert.equal(record.commit, plan.commit);
    assert.equal(record.planHash, plan.planHash);
  }
  assert.equal(result.exitCode, 0);
  assert.equal(result.lines.at(-1), 'COMPLETE');
  assert.ok(result.lines.includes('WORKER_CHECKS_PASSED') && result.lines.includes('RESIDUAL 0'));
  assert.equal(report.cleanup, true);
  assert.deepEqual(report.study, plan.manifest.study);
  assert.equal(report.study.version, 2);
  const rows = prefix => result.lines.filter(s => s.startsWith(prefix)).map(s => JSON.parse(s.slice(prefix.length)));
  assert.deepEqual(report.episodes, rows('TURN_RECORD '));
  assert.deepEqual([report.totals], rows('TURN_TOTALS '));
  assert.deepEqual(verifyStudy(report.study, report.episodes), report.totals);
  assert.equal(report.totals.invalid, 0);
}

// Explicit offline export only. Historical demonstration and development runs
// overlap the sample selector. Never add a controlled evaluation while running.
export function freezeMemory(report, result, plan) {
  verifyHistory(report, result, plan);
  const splits = [...new Set(report.study.tasks.map(t => t.split))];
  assert.ok(splits.every(s => s === 'development' || s === 'demo'), 'Reserved evaluation excluded');
  const unique = new Map();
  for (const row of report.episodes) {
    // Unsupported worker output is not a past repair. Keep premature finishes
    // and partial attempts alongside recoveries, without weighting duplicates.
    if (row.turns.some(turn => turn.action === null)) continue;
    const turns = row.turns.map(({observation, action, result}) => ({observation, action, result}));
    const episode = {turns, after: row.after, success: row.score === 1};
    unique.set(JSON.stringify(episode), structuredClone(episode));
  }
  assert.ok(unique.size, 'No usable historical episodes');
  return snapshot({source: {commit: plan.commit, splits}, episodes: [...unique.values()]});
}

const saved = JSON.parse(readFileSync(new URL('./experience.json', import.meta.url), 'utf8'));
export const corpus = snapshot(saved);
assert.equal(saved.version, corpus.version, 'Unexpected memory version');

// Compare only observed faults. Healthy fields and two unmeasured probes do
// not count as shared symptoms. A multi-fault example is useful only if its
// historical action changed a symptom that is also present in this turn.
function symptoms({services, read, preserved, write}) {
  const faults = new Set();
  for (const name of ['redis', 'api', 'proxy']) {
    if (services[name] === (name === 'redis' ? 'paused' : 'exited')) faults.add(name);
  }
  if (read === false || preserved === false) faults.add('read');
  if (write === false) faults.add('write');
  return faults;
}

export function retrieve(observation) {
  const current = symptoms(observation);
  const matches = [];
  for (const episode of corpus.episodes) {
    for (const [index, turn] of episode.turns.entries()) {
      const after = episode.turns[index + 1]?.observation ?? episode.after;
      const before = symptoms(turn.observation), next = symptoms(after);
      const common = [...before].filter(f => current.has(f));
      if (!common.length) continue;
      const similarity = common.length / new Set([...current, ...before]).size;
      if (!common.some(f => !next.has(f)) && !(similarity === 1 && !episode.success)) continue;
      matches.push({...turn, after, success: episode.success, similarity});
    }
  }
  matches.sort((a, b) => b.similarity - a.similarity || Number(b.success) - Number(a.success));
  return freeze(matches.filter((item, i) => matches.findIndex(m => m.action === item.action) === i).slice(0, 2));
}
