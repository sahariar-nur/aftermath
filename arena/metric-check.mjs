import {LocalEvaluator} from '@future-agi/agent-learning-kit/evals/local';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {grade} from './reward.mjs';

const version=JSON.parse(readFileSync(new URL('node_modules/@future-agi/agent-learning-kit/package.json',import.meta.url))).version;
const evaluator=new LocalEvaluator({strictMode:true});
const sample='same-value';
const checks=[];
for(const option of ['expected_output','expected']){
  const run=evaluator.evaluate('equals',[{response:sample}],{[option]:sample});
  const [{name,output,reason}]=run.results.eval_results;
  checks.push({option,name,output,reason});
}
assert.deepEqual(checks.map(x=>[x.output,x.reason]),[[0,'METRIC_CONFIG_INVALID'],[1,'EQUAL']]);
assert.equal((await grade(sample,sample)).score,1);
assert.equal((await grade(sample,'other-value')).score,0);
console.log(JSON.stringify({version,checks},null,2));
