import assert from 'node:assert/strict';
import {runJudge} from './worker.mjs';

// Fixed conformance fixtures in the same disposable runtime as a judge submission.
const observation={services:{redis:'running',api:'exited',proxy:'running'}};
const valid=`
  const {services}=JSON.parse(process.argv[2]);
  if(process.getuid()===0 || services.api!=='exited')process.exit(1);
  process.stdout.write(JSON.stringify({plan:['start-api']}));
`;
assert.deepEqual(runJudge(valid,observation),{policyStatus:'OK',proposal:{plan:['start-api']}});
for(const [source,policyStatus] of [
  ['console.log("invalid")','INVALID'],
  ['process.stdout.write("x".repeat(5000))','OUTPUT_LIMIT'],
  ['setTimeout(()=>{},10000)','TIMEOUT']
]){
  assert.deepEqual(runJudge(source,observation),{proposal:null,policyStatus});
}
assert.equal(runJudge(valid,observation).policyStatus,'OK');
console.log('WORKER_CHECKS_PASSED');
