import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {recall,nominate} from './recall.mjs';
import {parseFaults,options,recover,verifyRecovery} from './rescue.mjs';
import {models} from '../dist/providers.js';

const bytes=execFileSync('git',['show','HEAD:docs/track05/tournament-49.json']);
const services=['redis','api','proxy'];
const memory=recall(bytes,services);
test('memory requires exact bytes and matching fault set',()=>{
  assert.deepEqual(memory.unresolved,['proxy']);
  assert.deepEqual(memory.executed,['resume-redis','start-api']);
  assert.throws(()=>recall(Buffer.concat([bytes,Buffer.from(' ')]),services));
  for(const bad of ['redis,redis','other','api,',''])assert.throws(()=>parseFaults(bad));
});
test('planner rejects guesses and runs keyless',async()=>{
  const strategy={faults:['api'],memory:recall(bytes,['api'])};
  const reply=content=>async()=>({ok:true,json:async()=>({model:models.groq,
    choices:[{finish_reason:'stop',message:{content}}]})});
  assert.deepEqual(await nominate(strategy,null),{first:null,status:'KEYLESS'});
  assert.equal((await nominate(strategy,'stub',reply('start-proxy'))).first,null);
  assert.equal((await nominate(strategy,'stub',reply('start-api'))).first,'start-api');
});

function harness(){
  const states={redis:'running',api:'running',proxy:'running'},executed=[];
  return {
    async open(faults,mode){
      assert.equal(mode,'adaptive');
      for(const s of faults)states[s]=s==='redis'?'paused':'exited';
    },
    async probe(){
      const good=Object.values(states).every(x=>x==='running');
      return {states:{...states},executed:[...executed],refused:false,expectedHash:'a'.repeat(64),
        directHash:states.redis==='running'?'a'.repeat(64):null,keyMatched:good,
        observedHash:good?'a'.repeat(64):null,http:good?200:null,preserved:states.redis==='running'?true:null,
        alk:Number(good),score:Number(good)};
    },
    repairOne(action){
      const service=services[options(services).indexOf(action)];
      assert.notEqual(states[service],'running');
      states[service]='running';
      executed.push(action);
    },
    async score(){return this.probe()},
    async reset(){this.closed=true}
  };
}
test('seven combinations, offline and every proposed first move, require fresh probes',async()=>{
  for(let mask=1;mask<8;mask++){
    const faults=services.filter((_,i)=>mask&(1<<i));
    for(const first of [null,...options(faults)]){
      const strategy={first,faults,memory:recall(bytes,faults)};
      const episode=harness(),record=await recover(episode,strategy);
      assert.equal(episode.closed,true);
      assert.equal(verifyRecovery(record,strategy),'RECOVERED');
      assert.equal(record.checks.length,faults.length+1);
      if(first)assert.deepEqual(record.plans[0],{move:first,source:'groq'});
      if(mask===7&&!first)assert.deepEqual(record.plans[0],{move:'start-proxy',source:'failed episode'});
      for(const change of [{score:0},{preserved:false},{observedHash:'b'.repeat(64)},{http:404},{executed:[]},
        {keyMatched:false},{directHash:null},{directHash:'b'.repeat(64)}]){
        const edited=structuredClone(record);
        Object.assign(edited.checks.at(-1),change);
        assert.throws(()=>verifyRecovery(edited,strategy));
      }
      assert.throws(()=>verifyRecovery({...record,reset:false},strategy));
    }
  }
});
test('missing direct evidence halts repairs, errors still reset',async()=>{
  const strategy={faults:['api'],first:null,memory:recall(bytes,['api'])};
  const episode=harness(),read=episode.probe.bind(episode);
  episode.probe=async()=>({...await read(),preserved:false,directHash:'b'.repeat(64)});
  const record=await recover(episode,strategy);
  assert.equal(record.plans.length,0);
  assert.equal(verifyRecovery(record,strategy),'UNKNOWN');
  const broken=harness();
  broken.probe=async()=>{throw Error('read failed')};
  await assert.rejects(recover(broken,strategy),/read failed/);
  assert.equal(broken.closed,true);
});
