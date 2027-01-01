import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectTasks} from './tasks.mjs';
import {freezeMemory, verifyHistory} from './experience.mjs';
import {analyze, timeline, pairedEffects} from './lab-report.mjs';

const [command, value, number, ...extra] = process.argv.slice(2);
assert.ok(!extra.length && (['lab','trace'].includes(command) || !number));
if (command === 'list') {
  console.table(selectTasks(value ?? 'all').map(({id, family, difficulty, split, budget}) =>
    ({id, family, difficulty, split, budget})));
} else if (['show','freeze','lab','trace'].includes(command)) {
  assert.match(value, /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
  const load = file => JSON.parse(readFileSync('artifacts/track05/' + value + '/' + file + '.json', 'utf8'));
  const result = load('result'), plan = load('plan');
  assert.equal(plan.id, value);
  if (command === 'freeze') {
    console.log(JSON.stringify(freezeMemory(load('interactive-v2'), result, plan)));
  } else if (command === 'show') {
    const report = load('interactive-v2');
    verifyHistory(report, result, plan);
    console.log('Commit', report.commit, '· project cleanup verified');
    console.table(report.episodes.map(row => ({
      task: row.task.id, policy: row.policy, stop: row.stop, score: row.score, reset: row.reset,
      actions: row.turns.map(turn => turn.action ?? turn.result).join(' → ')
    })));
    console.table(report.totals.policies);
  } else {
    const report = load('lab-v3');
    for (const record of [result, report]) {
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
    assert.deepEqual(report.episodes, rows('LAB_ROW '));
    assert.deepEqual([report.totals], rows('LAB_TOTALS '));
    assert.deepEqual(analyze(value, report.study, report.episodes), report.totals);
    if (command === 'trace') assert.ok(number, 'Specify a recorded episode number');
    if (!number) console.log('Recorded lab · commit', report.commit, '· project cleanup verified');
    if (number) {
      assert.match(number, /^[1-9][0-9]?$/);
      const row = report.episodes[Number(number) - 1];
      assert.ok(row, 'Episode outside this run');
      const episode = timeline(row);
      const data = command === 'trace' ?
        await (await import('../scripts/track05-lab-trace.mjs')).replayTrace(value, episode) : episode;
      console.log(JSON.stringify(data, null, 2));
    } else {
      console.table(report.totals, ['attempted','valid','wins','failures','unknown','environmentErrors',
        'actions','durationMs','invocations','retrievals','fallbacks','unsupported']);
      const pairs = pairedEffects(report.episodes);
      if (Object.keys(pairs).length) console.table(pairs);
      console.table(report.episodes.map((row, i) => ({
        episode: i + 1, task: row.task.id, trial: row.trial, policy: row.policy,
        outcome: timeline(row).outcome, actions: row.turns.map(t => t.action ?? t.result).join(' → ')
      })));
    }
  }
} else throw Error('Use list [selector], show RUN-ID, freeze RUN-ID, lab RUN-ID [episode] or trace RUN-ID episode');
