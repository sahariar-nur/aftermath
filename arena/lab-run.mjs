import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate as yieldTurn} from 'node:timers/promises';
import {Fixture} from './fixture.mjs';
import {planLab, schedule} from './lab-plan.mjs';
import {runEpisode} from './lab.mjs';
import {analyze} from './lab-report.mjs';
import {createRequester} from './bridge.mjs';

const plan = JSON.parse(readFileSync('study.json', 'utf8'));
const bytes = plan.policies.includes('judge') ? readFileSync('judge.source') : null;
assert.deepEqual(plan, planLab(plan, bytes));
const runId = process.env.ARENA_ID.slice(3);
const controller = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => controller.abort());
const bridge = plan.groq ? createRequester() : null;
const episodes = [];
try {
  for (const entry of schedule(plan)) {
    await yieldTurn();
    controller.signal.throwIfAborted();
    const row = await runEpisode({plan, entry, runId, fixture: new Fixture(), signal: controller.signal,
      ask: bridge?.ask, judge: bytes?.toString('utf8')});
    console.log('LAB_ROW ' + JSON.stringify(row));
    episodes.push(row);
    if (!row.valid) throw Error('INCONCLUSIVE_EPISODE');
  }
  console.log('LAB_TOTALS ' + JSON.stringify(analyze(runId, plan, episodes)));
} finally {
  bridge?.close();
}
