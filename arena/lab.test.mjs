import test from 'node:test';
import assert from 'node:assert/strict';
import {boundary, bundledWorker as worker} from './test-stack.mjs';
import {Fixture} from './fixture.mjs';
import {runEpisode} from './lab.mjs';
import {analyze, pairedEffects, timeline} from './lab-report.mjs';
import {parseLab, planLab, schedule, hostModel} from './lab-plan.mjs';
import {corpus} from './experience.mjs';
import {programFor} from './prerequisites.mjs';

const runId = 'unit';
async function matrix(plan, ask) {
  const rows = [];
  for (const entry of schedule(plan))
    rows.push(await runEpisode({plan, entry, runId, fixture: new Fixture(), worker, ask}));
  return rows;
}

test('reserve public holdout and bind trials, budgets, policies and exact memory version before evaluation', () => {
  const plan = planLab(parseLab(['held-out,judge:api+missing:3','--trials','2','--agents','local,local-memory']));
  assert.equal(plan.memoryVersion, corpus.version);
  assert.equal(plan.hashes.local, plan.hashes['local-memory']);
  assert.deepEqual(plan.tasks.map(t => t.split), ['held-out', 'judge']);
  assert.equal(plan.count, 8);
  assert.deepEqual(schedule(plan).map(e => e.policy), ['local','local-memory','local','local-memory',
    'local-memory','local','local-memory','local']);
  for (const args of [['api','--policy'],['api','--fallback'],['easy,api'],['easy','--trials','0'],
    ['easy','--agents','local,local'],['unknown'],['easy','--agents','judge'],['all','--trials','5']])
    assert.throws(() => planLab(parseLab(args)));
});

test('real local inference and ALK run on matched test fixtures, independent reset and frozen memory', async t => {
  const {db} = boundary(t);
  const plan = planLab(parseLab(['api-capacity,redis-missing','--agents','local,local-memory,baseline','--trials','2']));
  const rows = JSON.parse(JSON.stringify(await matrix(plan)));
  const totals = analyze(runId, plan, rows);
  assert.equal(totals.local.valid, 4);
  assert.equal(totals.local.retrievals, 0);
  assert.ok(totals['local-memory'].retrievals > 0);
  assert.equal(totals.baseline.wins, 0);
  assert.equal(totals.local.claims, totals.local.invocations);
  assert.equal(db.size, 0);
  assert.equal(new Set(rows.map(row => row.final.expectedHash)).size, 12);
  for (const edit of [r => r.trial++, r => r.decisions[0].assessment.alk ^= 1,
    r => r.decisions[0].similarities.push(1), r => r.final.alk ^= 1, r => r.reset = false]) {
    const changed = structuredClone(rows);
    edit(changed[0]);
    assert.throws(() => analyze(runId, plan, changed));
  }
});

test('two genuine adapter turns with fixture responses consume only public history and produce claim receipts', async t => {
  boundary(t);
  const plan = planLab(parseLab(['api-capacity','--agents','groq,groq-memory']));
  const seen = [];
  const ask = hostModel(plan, 'fixture-only', async (_, {body}) => {
    const prompt = JSON.parse(body);
    const input = JSON.parse(prompt.messages[1].content);
    seen.push(input);
    assert.doesNotMatch(body, /api-capacity|expectedHash|taskId|fixture-only/);
    const decision = input.observation.write === false ?
      {action: 'restore-capacity', claim: 'write-blocked'} : {action: 'start-api', claim: 'service-down'};
    return Response.json({model: plan.groq.model, usage: {prompt_tokens: 8, completion_tokens: 2},
      choices: [{finish_reason: 'stop', message: {content: JSON.stringify(decision)}}]});
  });
  const rows = await matrix(plan, ask);
  const totals = analyze(runId, plan, rows);
  assert.equal(totals.groq.wins, 1);
  assert.equal(totals.groq.tokens, 20);
  assert.equal(totals.groq.fallbacks, 0);
  assert.equal(totals['groq-memory'].invocations, 2);
  assert.deepEqual(seen.map(i => i.history.length), [0,1,0,1]);
  assert.deepEqual(seen.map(i => i.memory.length > 0), [false,false,true,true]);
  const trace = timeline(rows[0]);
  assert.equal(trace.turns[0].after.write, false);
  assert.equal(trace.turns[1].decision.assessment.alk, 1);
  assert.equal(trace.outcome, 'RECOVERED');
  await assert.rejects(ask({index: 1, input: seen.at(-1)}));
});

test('keyless and timeout episodes cannot become model wins, even when the fallback succeeds', async t => {
  boundary(t);
  for (const fallback of [false, true]) {
    const plan = planLab(parseLab(['api','--agents','groq',...(fallback ? ['--fallback'] : [])]));
    for (const status of ['UNAVAILABLE','TIMEOUT','INVALID']) {
      const rows = await matrix(plan, async () => ({status, called: status !== 'UNAVAILABLE', usage: null}));
      const totals = analyze(runId, plan, rows).groq;
      assert.equal(totals.wins, 0);
      assert.equal(totals.unknown, Number(!fallback && status !== 'INVALID'));
      assert.equal(totals.fallbackWins, Number(fallback));
      assert.equal(totals.invalidDecisions, Number(status === 'INVALID'));
      assert.equal(rows[0].decisions[0].source, fallback ? 'good' : 'none');
    }
  }
});

test('a false completion claim earns no operational reward, and infrastructure failure stays unknown', async t => {
  boundary(t);
  const plan = planLab(parseLab(['capacity','--agents','groq']));
  const rows = await matrix(plan, async () => ({status: 'OK', called: true, usage: null,
    decision: {action: 'finish', claim: 'recovered'}}));
  const totals = analyze(runId, plan, rows).groq;
  assert.equal(totals.categories['unsupported-success'], 1);
  assert.equal(totals.incomplete, 1);
  assert.equal(rows[0].score, 0);
  const failed = await matrix(plan, async () => {throw Error('lost transport');});
  assert.equal(analyze(runId, plan, failed).groq.environmentErrors, 1);
  assert.equal(timeline(failed[0]).outcome, 'UNKNOWN');
});

test('a changed move is distinct from a paired win, and fallback cases are excluded', () => {
  const row = {valid: true, policy: 'groq', task: {id: 'capacity'}, programHash: 'same',
    trial: 1, decisions: [{source: 'groq'}], turns: [{action: 'finish', result: 'finished'}], score: 0};
  const memory = {...row, policy: 'groq-memory', turns: [{action: 'restore-capacity', result: 'applied'}]};
  const result = pairedEffects([row, memory, {...row, trial: 2}, {...memory, trial: 2, score: 1},
    {...row, trial: 3}, {...memory, trial: 3, score: 1, decisions: [{fallback: true}]}]);
  assert.deepEqual(result.groq, {pairs: 2, excluded: 1, bothWon: 0, bothFailed: 1,
    memoryOnly: 1, withoutOnly: 0, changedSequences: 2, deltaWins: 1});
});

test('prerequisite v1 is opt-in, independently identified and paired with the same worker', () => {
  assert.deepEqual(planLab(parseLab(['missing'])).policies, ['good','baseline','local','local-memory']);
  const options = parseLab(['missing','--agents','local,local-prereq-v1,local-prereq-v1-memory']);
  const {hashes, maxRequests} = planLab(options);
  assert.equal(maxRequests, 0);
  assert.notEqual(hashes.local, hashes['local-prereq-v1']);
  assert.equal(hashes['local-prereq-v1'], hashes['local-prereq-v1-memory']);
  assert.throws(() => planLab(parseLab(['missing','--agents','local-prereq-v2'])));
});

test('prerequisite worker only permits restoring missing data through a confirmed writable route', () => {
  const services = {redis: 'running', api: 'running', proxy: 'running'};
  const missing = {services, health: 200, http: 404, read: false, preserved: false, write: true};
  const memory = [{action: 'restore-value', result: 'applied', success: true, similarity: 1, private: 'EXCLUDE'}];
  const source = programFor('local-prereq-v1-memory', [], memory);
  assert.doesNotMatch(source, /EXCLUDE|taskId|expectedHash|held-out|judge:|\r/);
  const choose = observation => worker(source, {observation,
    availableActions: ['restore-value', 'finish']}).proposal.action;
  assert.equal(choose(missing), 'restore-value');
  for (const change of [{write: false}, {write: null}, {preserved: null}, {preserved: true},
    {services: {...services, api: 'exited'}}]) assert.equal(choose({...missing, ...change}), 'finish');
});

test('paired prerequisite episodes share the same budget, replay checks, independent probe and ALK', async t => {
  boundary(t);
  const plan = planLab(parseLab(['judge:capacity+missing:2','--agents',
    'local,local-memory,local-prereq-v1,local-prereq-v1-memory']));
  const rows = await matrix(plan);
  const totals = analyze(runId, plan, rows);
  assert.ok(rows.every(row => row.valid && row.reset && row.task.budget === 2 && row.turns.length <= 2));
  const combined = rows[3];
  assert.deepEqual(combined.turns.map(turn => turn.action), ['restore-capacity', 'restore-value']);
  assert.equal(combined.final.alk, 1);
  assert.equal(totals['local-prereq-v1'].retrievals, 0);
  assert.equal(totals['local-prereq-v1-memory'].claims, 2);
  assert.equal(totals['local-prereq-v1-memory'].retrievals, 2);
  assert.equal(pairedEffects(rows)['local-prereq-v1'].memoryOnly, 1);
  combined.programHash = plan.hashes.local;
  assert.throws(() => analyze(runId, plan, rows));
});
