import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectTasks} from './tasks.mjs';
import {verifyStudy} from './experiment.mjs';

const [command, value, ...extra] = process.argv.slice(2);
assert.ok(!extra.length);
if (command === 'list') {
  console.table(selectTasks(value ?? 'all').map(({id, family, difficulty, split, budget}) =>
    ({id, family, difficulty, split, budget})));
} else if (command === 'show') {
  assert.match(value, /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
  const load = file => JSON.parse(readFileSync('artifacts/track05/' + value + '/' + file + '.json', 'utf8'));
  const report = load('interactive-v2'), result = load('result'), plan = load('plan');
  for (const record of [plan, result, report]) {
    assert.equal(record.id, value);
    assert.equal(record.commit, plan.commit);
    assert.equal(record.planHash, plan.planHash);
  }
  assert.equal(result.exitCode, 0);
  assert.equal(result.lines.at(-1), 'COMPLETE');
  assert.ok(result.lines.includes('WORKER_CHECKS_PASSED') && result.lines.includes('RESIDUAL 0'));
  assert.equal(report.cleanup, true);
  assert.deepEqual(report.study, plan.manifest.study);
  const rows = prefix => result.lines.filter(s => s.startsWith(prefix)).map(s => JSON.parse(s.slice(prefix.length)));
  assert.deepEqual(report.episodes, rows('TURN_RECORD '));
  assert.deepEqual([report.totals], rows('TURN_TOTALS '));
  assert.deepEqual(verifyStudy(report.study, report.episodes), report.totals);
  assert.equal(report.totals.invalid, 0);
  console.log('Commit', report.commit, '· project cleanup verified');
  console.table(report.episodes.map(row => ({
    task: row.task.id, policy: row.policy, stop: row.stop, score: row.score, reset: row.reset,
    actions: row.turns.map(turn => turn.action ?? turn.result).join(' → ')
  })));
  console.table(report.totals.policies);
} else throw Error('Use node arena/inspect.mjs list [selector] or show RUN-ID');
