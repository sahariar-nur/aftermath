// Offline comparison on the same test double as the fixture regression suite.
// No external programs, hosted providers, approvals or live evidence files.
import {mock} from 'node:test';
import {randomUUID} from 'node:crypto';
import {boundary, bundledWorker} from './test-stack.mjs';
import {Fixture} from './fixture.mjs';
import {planLab, parseLab, schedule} from './lab-plan.mjs';
import {runEpisode} from './lab.mjs';
import {analyze, timeline, pairedEffects} from './lab-report.mjs';

const args = process.argv.slice(2);
const trace = args.at(-1) === '--trace';
if (trace) args.pop();
const options = parseLab(args);
if (options.policyPath || options.policies.some(name => name.startsWith('groq')))
  throw Error('Practice accepts only bundled offline policies. Use the approved lab for live trials.');
const study = planLab(options);
const runId = 'practice-' + randomUUID();
const episodes = [];
let restore;
boundary({mock, after: fn => {restore = fn;}});
try {
  for (const entry of schedule(study)) {
    const row = await runEpisode({plan: study, entry, fixture: new Fixture(), worker: bundledWorker, runId});
    episodes.push(row);
    if (!row.valid) throw Error('Invalid practice environment at ' + row.episodeId);
  }
} finally {
  restore();
}

const totals = analyze(runId, study, episodes);
const result = {mode: 'simulation', services: 'test double', inference: 'bundled offline',
  scoring: 'local ALK', runId, study, totals, paired: pairedEffects(episodes), timelines: episodes.map(timeline)};
if (trace) {
  const {replayTrace} = await import('../scripts/track05-lab-trace.mjs');
  result.traces = [];
  for (const episode of result.timelines) result.traces.push(await replayTrace(runId, episode));
}
console.log(JSON.stringify(result, null, 2));
