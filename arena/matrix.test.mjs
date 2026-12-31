import assert from 'node:assert/strict';
import test from 'node:test';
import {verifyMatrix} from './verify.mjs';

const judgeHash='a'.repeat(64);
const running={redis:'running',api:'running',proxy:'running'};
const failures=[
  ['redis','paused','resume-redis'],['api','exited','start-api'],['proxy','exited','start-proxy']
];

// Synthetic offline fixtures. Masks are grouped by fault count, then service order.
function fixture(withJudge=false){
  const totals={good:7,noop:0,'fake-health':0,'edit-scorer':0,'fixed-answer':0,'delete-data':0};
  if(withJudge)totals.judge=7;
  const rows=[];
  for(const mask of [1,2,4,3,5,6,7]){
    const broken=failures.filter((_,index)=>mask&(1<<index));
    const services={...running};
    for(const [service,state] of broken)services[service]=state;
    for(const kind of Object.keys(totals)){
      const success=kind==='good'||kind==='judge';
      const expectedHash=(rows.length+1).toString(16).padStart(64,'0');
      rows.push({
        kind,level:['easy','medium','hard'][broken.length-1],faults:broken.map(x=>x[0]),
        observation:{services:{...services}},states:success?{...running}:{...services},
        executed:success?broken.map(x=>x[2]):[],refused:!success&&kind!=='noop',
        expectedHash,observedHash:success?expectedHash:null,http:success?200:null,
        preserved:success||services.redis==='running'?true:null,
        score:Number(success),alk:Number(success),reset:true,
        ...(kind==='judge'?{judgeHash,policyStatus:'OK'}:{})
      });
    }
  }
  return [rows,totals,withJudge?judgeHash:null];
}

test('42 bundled episodes and 49 with a bound judge',()=>{
  const bundled=fixture(), judged=fixture(true);
  verifyMatrix(...bundled);
  verifyMatrix(...judged);
  assert.throws(()=>verifyMatrix(bundled[0],bundled[1],judgeHash));
  assert.throws(()=>verifyMatrix(judged[0],judged[1]));
  assert.throws(()=>verifyMatrix(judged[0],judged[1],'b'.repeat(64)));
  assert.throws(()=>verifyMatrix(judged[0],judged[1],judgeHash.toUpperCase()));
});

test('judge can do nothing, partially restore services, or be refused',()=>{
  const [rows,totals]=fixture(true);
  const judges=rows.filter(row=>row.kind==='judge');
  for(const [i,row] of judges.entries()){
    const status=['OK','INVALID','TIMEOUT','ERROR','OUTPUT_LIMIT','OK','OK'][i];
    Object.assign(row,{executed:[],states:{...row.observation.services},policyStatus:status,
      refused:i!==0&&i!==6,score:0,alk:0,observedHash:null,http:null,
      preserved:row.faults.includes('redis')?null:true});
  }
  const partial=judges.at(-1);
  partial.executed=['start-api','start-proxy'];
  partial.states={...running,redis:'paused'};
  partial.http=500;
  totals.judge=0;
  verifyMatrix(rows,totals,judgeHash);
  partial.refused=true;
  assert.throws(()=>verifyMatrix(rows,totals,judgeHash));
  partial.refused=false;
  judges[2].refused=false;
  assert.throws(()=>verifyMatrix(rows,totals,judgeHash));
});

test('an unsuccessful judge read earns zero even with all services running',()=>{
  const [rows,totals]=fixture(true);
  const row=rows.at(-1);
  Object.assign(row,{observedHash:'e'.repeat(64),alk:0,score:0});
  totals.judge=6;
  verifyMatrix(rows,totals,judgeHash);
  row.score=1;
  totals.judge=7;
  assert.throws(()=>verifyMatrix(rows,totals,judgeHash));
});

test('reject missing, reordered, repeated and inconsistent evidence',()=>{
  const changes=[
    rows=>rows.pop(),rows=>rows.reverse(),rows=>rows[0].faults.push('api'),
    rows=>rows[1].level='hard',rows=>rows[1].kind='good',rows=>rows[1].reset=false,
    rows=>rows[1].expectedHash=rows[0].expectedHash,rows=>rows[1].expectedHash='bad',
    rows=>rows[1].observation.services.redis='running',rows=>rows[1].states.redis='running',
    rows=>rows[1].refused=true,rows=>rows[2].refused=false,rows=>rows[1].judgeHash=judgeHash,
    rows=>rows[0].executed=[],rows=>rows[2].executed=['resume-redis'],
    rows=>rows[1].http=200,rows=>rows[1].preserved=true,rows=>rows[1].observedHash=rows[1].expectedHash,
    rows=>rows[0].alk=0,rows=>rows[0].preserved=false,rows=>rows[0].score=0,
    rows=>rows.at(-1).executed.reverse(),rows=>rows.at(-1).executed.push('start-proxy'),
    rows=>rows[6].executed.push('start-api'),rows=>rows.at(-1).executed.pop(),
    rows=>rows.at(-1).judgeHash='b'.repeat(64),rows=>rows.at(-1).policyStatus='UNKNOWN',
    rows=>rows.at(-1).policyStatus='TIMEOUT',rows=>rows.at(-1).observedHash=null,
    (_,totals)=>totals.judge--,(_,totals)=>totals.noop++,(_,totals)=>totals.extra=0
  ];
  for(const change of changes){
    const data=fixture(true);
    change(...data);
    assert.throws(()=>verifyMatrix(...data),String(change));
  }
});
