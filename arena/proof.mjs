import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {LocalEvaluator} from '@future-agi/agent-learning-kit/evals/local';
import {grade} from './reward.mjs';
import {verifyMatrix} from './verify.mjs';
import {verifyRecovery} from './rescue.mjs';
import {verifyCapacity} from './capacity-check.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
const git=name=>execFileSync('git',['show','HEAD:'+name],{cwd:new URL('../',import.meta.url)});
export function evidence(){
  const raw=git('docs/track05/tournament-49.json');
  return {raw,policy:git('examples/two-moves.cjs'),
    rescue:JSON.parse(git('docs/track05/rescue.json')),
    capacity:JSON.parse(git('docs/track05/capacity.json'))};
}

export async function prove({raw,policy,rescue,capacity}){
  const matrix=JSON.parse(raw);
  const {faults,memory}=rescue.strategy;
  assert.equal(hash(raw),memory.sha256);
  assert.equal(hash(policy),matrix.judgeHash);
  verifyMatrix(matrix.episodes,matrix.scores,matrix.judgeHash);
  for(const trial of [matrix,rescue,capacity]){
    assert.equal(trial.cleanup,'RESIDUAL 0');
    assert.equal(trial.shutdown,'shutdown verified');
  }
  assert.equal(verifyCapacity(capacity.record),capacity.verdict);
  const before=matrix.episodes[memory.episode-1];
  assert.equal(memory.id,matrix.id);
  assert.equal(before.kind,'judge');
  assert.equal(before.policyStatus,'OK');
  assert.deepEqual(before.faults,faults);
  assert.deepEqual(before.executed,memory.executed);
  assert.deepEqual(faults.filter(k=>before.states[k]!=='running'),memory.unresolved);
  assert.equal(before.score,0);
  assert.equal(before.preserved,true);
  assert.equal(before.http,null);
  // The first public record predates direct hash projection. Only that
  // pinned record may use the original contract.
  const legacy=rescue.id==='8d145edc-7e43-44a2-8af0-e9b8cc8b9d55';
  const result=verifyRecovery(rescue.record,{...rescue.strategy,first:rescue.proposal.first},{legacy});
  assert.equal(result,rescue.verdict);
  assert.equal(result,'RECOVERED');
  const {checks,plans}=rescue.record;
  assert.deepEqual(checks[0].states,before.observation.services);
  assert.ok(plans.some(p=>p.source==='failed episode'));
  const after=checks.at(-1);
  assert.notEqual(before.expectedHash,after.expectedHash);
  assert.equal(after.score,1);

  // Re-evaluate the retained digests. The original sandbox evaluated raw
  // random values. Those values are never written to this repository.
  const evaluator=new LocalEvaluator({strictMode:true});
  const metric=[];
  for(const option of ['expected_output','expected']){
    const run=evaluator.evaluate('equals',[{response:after.observedHash}],{
      [option]:after.expectedHash,caseSensitive:true,trim:false
    });
    const [row]=run.results.eval_results;
    metric.push({option,output:row.output,reason:row.reason});
  }
  assert.deepEqual(metric.map(r=>[r.output,r.reason]),[[0,'METRIC_CONFIG_INVALID'],[1,'EQUAL']]);
  for(const row of [before,...checks])
    assert.equal((await grade(row.observedHash,row.expectedHash)).score,row.alk);
  return {
    mode:'Recorded runs, local Future AGI ALK digest replay',
    before:{run:matrix.id,episode:memory.episode,executed:before.executed,
      stillDown:memory.unresolved,redisPreserved:before.preserved,http:before.http,alk:before.alk},
    after:{run:rescue.id,plans,probeScores:checks.map(c=>c.alk),
      redisPreserved:after.preserved,http:after.http,alk:after.alk},
    sameDigestCheck:metric,capacity:capacity.verdict
  };
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(await prove(evidence()),null,2));
