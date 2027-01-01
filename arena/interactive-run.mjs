import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate as yieldTurn} from 'node:timers/promises';
import {Fixture} from './fixture.mjs';
import {design, verifyStudy} from './experiment.mjs';
import {play} from './interactive.mjs';
import {sources} from './interactive-policies.mjs';
import {runTurn} from './worker.mjs';

const study = JSON.parse(readFileSync('study.json', 'utf8'));
const bytes = study.policies.includes('judge') ? readFileSync('judge.source') : null;
assert.deepEqual(study, design(study, bytes));
const programs = {...sources, judge: bytes?.toString('utf8')};
const controller = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => controller.abort());

const rows = [];
for (const task of study.tasks) for (const name of study.policies) {
  await yieldTurn();
  controller.signal.throwIfAborted();
  const row = await play(task, name, new Fixture(),
    input => runTurn(programs[name], input), controller.signal);
  row.programHash = study.hashes[name];
  rows.push(row);
  console.log('TURN_RECORD ' + JSON.stringify(row));
  // Retain the attempt, but never start another policy on an uncertain reset.
  if (!row.valid) throw Error('INCONCLUSIVE_EPISODE');
}
console.log('TURN_TOTALS ' + JSON.stringify(verifyStudy(study, rows)));
