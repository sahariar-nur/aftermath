import test from 'node:test';
import assert from 'node:assert/strict';
import {play, summarize} from './interactive.mjs';
import {parseArgs, design, verifyStudy} from './experiment.mjs';
import {selectTasks} from './tasks.mjs';

const [task] = selectTasks('judge:api:2');
const answer = action => ({policyStatus: 'OK', proposal: {action}});
const expectedHash = 'a'.repeat(64);
const write = 'b'.repeat(64);

function fixture() {
  let down = true;
  return {
    async open() {},
    async observe() {
      return {services: {redis: 'running', api: down ? 'exited' : 'running', proxy: 'running'},
        health: down ? null : 200, http: down ? null : 200, read: down ? null : true,
        write: down ? null : true, preserved: true};
    },
    async step(move) {
      if (!down || move !== 'start-api') return 'unavailable';
      down = false;
      return 'applied';
    },
    async evaluate() {
      return {expectedHash, instanceHash: 'c'.repeat(64), observation: await this.observe(),
        observedHash: down ? null : expectedHash, directHash: expectedHash, alk: Number(!down), injection: null,
        writeProof: down ? null : {post: 200, http: 200, expectedHash: write, observedHash: write,
          directHash: write, oomDelta: 0}};
    },
    async reset() { this.closed = true; }
  };
}

test('equal turns, previous result, budget and finish without disclosing evaluator state', async () => {
  const inputs = [];
  for (const policy of ['good', 'judge']) {
    const row = await play(task, policy, fixture(), input => {
      inputs.push(input);
      return answer(input.observation.read ? 'finish' : 'start-api');
    });
    assert.equal(row.score, 1);
    assert.equal(row.stop, 'finished');
    assert.equal(row.reset, true);
  }
  assert.deepEqual(inputs.slice(0, 2), inputs.slice(2));
  assert.deepEqual(inputs.map(i => [i.turn, i.remaining]), [[1,2],[2,1],[1,2],[2,1]]);
  assert.deepEqual(inputs[1].previous, {action: 'start-api', result: 'applied'});
  assert.equal(inputs[0].previous, null);
  assert.deepEqual(Object.keys(inputs[0]).sort(),
    ['availableActions','objective','observation','previous','remaining','status','turn','version']);
});

test('unavailable actions consume budget, early finish and invalid responses cannot award credit', async () => {
  for (const [reply, stop] of [
    [answer('finish'), 'finished'], [answer('start-proxy'), 'budget'], [answer('claim-healthy'), 'UNSUPPORTED'],
    [{policyStatus: 'OK', proposal: {action: 'start-api', score: 1}}, 'INVALID'],
    [{policyStatus: 'TIMEOUT', proposal: null}, 'TIMEOUT']
  ]) {
    const row = await play(task, 'judge', fixture(), () => reply);
    assert.deepEqual([row.valid, row.score, row.stop], [true, 0, stop]);
    assert.equal(row.turns.length, stop === 'budget' ? 2 : 1);
  }
  const row = await play(task, 'judge', fixture(), i => answer(i.previous ? 'bogus' : 'start-api'));
  assert.equal(row.final.alk, 1);
  assert.equal(row.score, 0);
});

test('failed infrastructure, absent evidence and cancellation are UNKNOWN, never a loss', async () => {
  for (const phase of ['open','observe','step','evaluate','reset','worker','evidence','interrupted']) {
    const env = fixture(), controller = new AbortController();
    if (phase === 'evidence') env.evaluate = async () => ({alk: 1});
    else if (phase === 'interrupted') env.reset = async () => {controller.abort(); env.closed = true;};
    else if (phase === 'observe') env.observe = async () => ({});
    else env[phase] = async () => {throw Error('infrastructure');};
    const row = await play(task, 'judge', env, () => phase === 'worker' ? env.worker() : answer('start-api'),
      controller.signal);
    assert.deepEqual([row.valid, row.score, row.stop, row.failure], [false, null, 'UNKNOWN', phase]);
    assert.equal(row.reset, phase !== 'reset');
    const totals = summarize([row], [task], ['judge']);
    assert.deepEqual(totals.policies.judge, {wins: 0, valid: 0, unknown: 1});
  }
});

test('operator rejects edits to receipts, actions, budget, policy identity, missing or duplicated rows', async () => {
  const study = design(parseArgs([task.id]), null);
  const row = await play(task, 'good', fixture(), () => answer('start-api'));
  row.programHash = study.hashes.good;
  assert.equal(verifyStudy(study, [row]).policies.good.wins, 1);
  for (const edit of [
    x => x.programHash = 'd'.repeat(64), x => x.score = 0, x => x.final.alk = 0,
    x => x.turns[0].remaining++, x => x.turns.reverse(), x => x.reset = false,
    x => x.final.directHash = null, x => x.final.writeProof.post = 500, x => x.after.read = null
  ]) {
    const copy = structuredClone(row);
    edit(copy);
    assert.throws(() => verifyStudy(study, [copy]));
  }
  assert.throws(() => verifyStudy(study, []));
  assert.throws(() => summarize([row, {...row, policy: 'judge'}], [task], ['good','judge']), /Reused seed/);
});

test('task selection and worker identity are bound to the approved study', () => {
  assert.deepEqual(selectTasks('sample').map(t => t.id), ['redis-api-proxy','api-capacity','redis-missing']);
  const argv = parseArgs(['demo','--matrix','--policy','judge-policy.cjs']);
  const study = design(argv, Buffer.from('test'));
  assert.equal(study.tasks.length, 2);
  assert.equal(study.policies.length, 9);
  assert.notEqual(study.hashes.judge, design(argv, Buffer.from('changed')).hashes.judge);
  assert.deepEqual(design(parseArgs(['api','--agent','noop']), null).policies, ['noop']);
  for (const args of [[], ['api','--agent','unknown'],['api','--matrix','--matrix'],
    ['api','--policy'],['api','--agent','adaptive','--policy','a.cjs']]) assert.throws(() => parseArgs(args));
});
