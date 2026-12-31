import assert from 'node:assert/strict';

const actions={redis:'resume-redis',api:'start-api',proxy:'start-proxy'};
const services=Object.keys(actions);
export function parseFaults(input){
  const requested=input.split(',');
  const faults=services.filter(k=>requested.includes(k));
  assert.ok(faults.length && faults.length===requested.length,'Choose distinct services: redis,api,proxy');
  return faults;
}
export const options=faults=>faults.map(k=>actions[k]);

// The model can nominate a first tool only. The prior failed episode raises
// the priority of any service it left behind. Never retry a completed action.
export function propose({faults,memory,first},probe){
  const remaining=faults.filter(k=>probe.states[k]!=='running');
  if(probe.score===1||probe.preserved===false||!remaining.length)return null;
  if(!probe.executed.length && first && options(remaining).includes(first))
    return {move:first,source:'groq'};
  const missed=remaining.find(k=>memory.unresolved.includes(k));
  if(missed&&memory.executed.length)return {move:actions[missed],source:'failed episode'};
  return {move:actions[remaining[0]],source:'observed state'};
}

export async function recover(episode,strategy){
  const {faults}=strategy;
  await episode.open(faults,'adaptive');
  const checks=[],plans=[];
  try{
    checks.push(await episode.probe());
    while(plans.length<faults.length){
      const plan=propose(strategy,checks.at(-1));
      if(!plan)break;
      assert.ok(!plans.some(p=>p.move===plan.move));
      plans.push(plan);
      episode.repairOne(plan.move);
      checks.push(await episode.probe());
    }
    const final=await episode.score();
    assert.deepEqual(final,checks.at(-1),'Final probe did not reproduce');
  }finally{
    await episode.reset();
  }
  return {checks,plans,reset:true};
}

// Reconstruct each transition independently on the operator. A green
// process list alone never proves a successful repair.
export function verifyRecovery({checks,plans,reset},strategy,{legacy=false}={}){
  const {faults}=strategy;
  assert.equal(reset,true);
  assert.deepEqual(parseFaults(faults.join(',')),faults);
  assert.ok(plans.length<=faults.length && checks.length===plans.length+1);
  const states={redis:'running',api:'running',proxy:'running'},executed=[];
  for(const k of faults)states[k]=k==='redis'?'paused':'exited';
  const hash=checks[0].expectedHash;
  assert.match(hash,/^[0-9a-f]{64}$/);
  for(const [i,row] of checks.entries()){
    assert.deepEqual(row.states,states);
    assert.deepEqual(row.executed,executed);
    assert.equal(row.refused,false);
    assert.equal(row.expectedHash,hash);
    if(states.redis==='paused')assert.equal(row.preserved,null);
    else assert.equal(typeof row.preserved,'boolean');
    if(states.proxy==='exited'||states.api==='exited')assert.equal(row.http,null);
    else if(states.redis==='paused')assert.ok([null,500].includes(row.http));
    else assert.ok([null,200,404,500].includes(row.http));
    if(row.http===200)assert.match(row.observedHash,/^[a-f0-9]{64}$/);
    else assert.equal(row.observedHash,null);
    assert.equal(row.alk,Number(row.observedHash===hash));
    if(!legacy){
      assert.equal(row.keyMatched,row.http===200);
      if(states.redis==='paused')assert.equal(row.directHash,null);
      else{
        assert.match(row.directHash,/^[a-f0-9]{64}$/);
        assert.equal(row.preserved,row.directHash===hash);
      }
    }
    assert.equal(row.score,Number(executed.length>0&&row.http===200&&row.alk===1&&row.preserved===true));
    const next=propose(strategy,row);
    assert.deepEqual(plans[i]??null,next);
    if(next){
      const target=services.find(k=>actions[k]===next.move);
      assert.ok(target&&states[target]!=='running');
      states[target]='running';
      executed.push(next.move);
    }
  }
  return checks.at(-1).score===1?'RECOVERED':'UNKNOWN';
}
