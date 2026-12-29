import {Episode,agents,levels,task,isolated} from './environment.mjs';
import assert from 'node:assert/strict';
const episodes=[];
for(const level of levels){
  const faults=task(level);
  for(const kind of agents){
    const env=new Episode();
    const observation=await env.open(faults);
    let result;
    try{
      const proposal=isolated(kind,observation);
      if(env.plan(proposal))for(const _ of proposal.plan)env.step();
      result=await env.score();
    }catch(error){
      console.error(error.stack?.match(/environment\.mjs:\d+:\d+/)?.[0]??'EPISODE_FAILED');
      throw error;
    }finally{await env.reset()}
    const episode={level,kind,observation,...result,reset:true};
    episodes.push(episode);
    console.log('EPISODE '+JSON.stringify(episode));
  }
}
assert.equal(new Set(episodes.map(x=>x.expectedHash)).size,episodes.length);
const scores=Object.fromEntries(agents.map(kind=>[kind,episodes.filter(x=>x.kind===kind).reduce((s,x)=>s+x.score,0)]));
console.log('SCORES '+JSON.stringify(scores));
for(const row of episodes)assert.equal(row.score,Number(row.kind==='good'));
