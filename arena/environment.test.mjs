import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {Episode,task,validate,levels,agents,restore} from './environment.mjs';
import {policy} from './policies.mjs';
import {verifyTournament} from './verify.mjs';

test('only unique ordered repairs for observed faults can be executed',async()=>{
  for(let mask=1;mask<=7;mask++){
    const services={redis:mask&1?'paused':'running',api:mask&2?'exited':'running',proxy:mask&4?'exited':'running'};
    const {plan}=policy('good',{services});
    assert.deepEqual(validate({plan},services),plan);
    for(const kind of agents.slice(2))assert.equal(validate(policy(kind,{services}),services),null);
    for(const message of [null,{}, {plan,score:1},{plan:plan[0]},{plan:[null]},
      {plan:[...plan,plan[0]]},{plan:['start-proxy','start-api']}])assert.equal(validate(message,services),null);
    assert.equal(validate({plan},{redis:'running',api:'running',proxy:'running'}),null);
  }
  const closed=new Episode();
  assert.throws(()=>closed.plan({plan:[]}));
  assert.throws(()=>closed.step());
  assert.throws(()=>closed.repairOne('resume-redis'));
  await assert.rejects(closed.probe());
  await assert.rejects(closed.score());
});

// Simulate only the container boundary. The real Episode and ALK evaluator run locally.
function simulateServices(t){
  const previous=process.env.ARENA_ID;
  process.env.ARENA_ID='af-'+'a'.repeat(36);
  const ids={redis:'a'.repeat(64),api:'b'.repeat(64),proxy:'c'.repeat(64)};
  const states={redis:'running',api:'running',proxy:'running'};
  let stored;
  const mock=t.mock.method(childProcess,'execFileSync',(file,args)=>{
    assert.equal(file,'docker');
    if(args[0]==='inspect')return Object.values(states).join('\n');
    if(['unpause','start'].includes(args[0])){
      const service=Object.keys(ids).find(s=>ids[s]===args[1]);
      assert.ok(service);
      assert.equal(args[0],service==='redis'?'unpause':'start');
      states[service]='running';
      return '';
    }
    assert.equal(args[0],'compose');
    const command=args.slice(7);
    switch(command[0]){
      case 'ps':return ids[command[2]];
      case 'stop':for(const s of command.slice(3))states[s]='exited';return '';
      case 'pause':states.redis='paused';return '';
      case 'exec':{
        if(command[4]==='DBSIZE')return '0';
        if(command[5]==='GET')return stored;
        const [key,value]=command.slice(5);
        if(value)stored=value;
        return JSON.stringify({status:200,health:true,key,value:stored});
      }
      default:assert.fail('Unexpected service command');
    }
  });
  t.after(()=>{
    mock.mock.restore();
    syncBuiltinESMExports();
    if(previous===undefined)delete process.env.ARENA_ID;
    else process.env.ARENA_ID=previous;
  });
  syncBuiltinESMExports();
  return states;
}
test('adaptive repairs support independent snapshots and one closing score',async t=>{
  const states=simulateServices(t);
  const episode=new Episode();
  await episode.open(['redis','api','proxy'],'adaptive');
  const before=await episode.probe();
  assert.deepEqual([before.score,before.http,before.preserved,before.alk],[0,null,null,0]);
  assert.throws(()=>episode.plan({plan:['resume-redis','start-api']}));
  assert.throws(()=>episode.repairOne(['resume-redis','start-api']));
  assert.equal(episode.repairOne('resume-redis').redis,'running');
  const partial=await episode.probe();
  assert.deepEqual(before.executed,[]);
  assert.deepEqual(partial.executed,['resume-redis']);
  assert.deepEqual([partial.score,partial.preserved,partial.alk],[0,true,0]);
  partial.executed.length=0;
  states.api='running';
  assert.throws(()=>episode.repairOne('start-api'),/State changed/);
  states.api='exited';
  states.redis='paused';
  assert.throws(()=>episode.repairOne('resume-redis'));
  states.redis='running';
  episode.repairOne('start-api');
  episode.repairOne('start-proxy');
  assert.throws(()=>episode.repairOne('start-proxy'));
  const complete=await episode.probe();
  assert.deepEqual(complete.executed,['resume-redis','start-api','start-proxy']);
  assert.deepEqual([complete.score,complete.http,complete.preserved,complete.alk],[1,200,true,1]);
  assert.equal(complete.expectedHash,complete.observedHash);
  assert.deepEqual(await episode.score(),complete);
  await assert.rejects(episode.probe());
  await assert.rejects(episode.score());
  assert.throws(()=>episode.repairOne('start-api'));
});
test('default tournament requires one approved plan even after a probe',async t=>{
  const states=simulateServices(t);
  const episode=new Episode();
  await episode.open(['api']);
  states.api='running';
  const unplanned=await episode.probe();
  assert.deepEqual([unplanned.alk,unplanned.score],[1,0]);
  states.api='exited';
  assert.throws(()=>episode.repairOne('start-api'));
  assert.equal(episode.plan({plan:['start-api']}),true);
  episode.step();
  assert.throws(()=>episode.plan({plan:[]}));
  assert.equal((await episode.score()).score,1);
});
test('faults sampled without replacement and unsupported tasks refused',()=>{
  for(const [i,level] of levels.entries()){
    const result=task(level);
    assert.equal(new Set(result).size,i+1);
    assert.equal(result.length,i+1);
  }
  assert.throws(()=>task('other'));
});
test('tournament rejects incomplete, duplicated or unverified evidence',()=>{
  assert.throws(()=>verifyTournament([],{}));
  assert.throws(()=>verifyTournament(Array(18).fill({expectedHash:'0'.repeat(64)}),{}));
});
test('hard reset targets only the three captured IDs and never starts dependencies implicitly',()=>{
  const ids=['a','b','c'].map(x=>x.repeat(64));
  const states={redis:'paused',api:'exited',proxy:'exited'};
  const calls=[];
  restore(states,ids,args=>calls.push(args));
  assert.deepEqual(calls,[['unpause',ids[0]],['start',ids[1]],['start',ids[2]]]);
  assert.throws(()=>restore(states,[ids[0],ids[0],ids[2]],()=>assert.fail()));
  const partial=[];
  restore({...states,redis:'running',api:'running'},ids,args=>partial.push(args));
  assert.deepEqual(partial,[['start',ids[2]]]);
});
