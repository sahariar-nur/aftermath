import assert from 'node:assert/strict';
import {runJudge,runTurn} from './worker.mjs';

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
const input={
  version:2,objective:'Restore reads and writes',status:'active',turn:1,remaining:2,
  availableActions:['resume-redis','start-api','start-proxy','restore-capacity','restore-value','finish'],
  previous:null,observation:{...observation,health:null,http:null,read:null,preserved:true,write:null}
};
const interactive=`
  const {observation,previous}=JSON.parse(process.argv[2]);
  if(process.getuid()===0)process.exit(1);
  const action=previous?.result==='applied' && observation.write===false?'restore-capacity':'start-api';
  console.log(JSON.stringify({action}));
`;
assert.deepEqual(runTurn(interactive,input),{policyStatus:'OK',proposal:{action:'start-api'}});
const next={...input,turn:2,remaining:1,previous:{action:'start-api',result:'applied'},
  observation:{services:{...observation.services,api:'running'},health:200,http:200,read:true,preserved:true,write:false}};
assert.deepEqual(runTurn(interactive,next),{policyStatus:'OK',proposal:{action:'restore-capacity'}});
console.log('WORKER_CHECKS_PASSED');
