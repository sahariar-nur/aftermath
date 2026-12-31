import {Episode,agents,isolated,levels} from './environment.mjs';
import {runJudge} from './worker.mjs';
import {verifyMatrix} from './verify.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const cases=[['redis'],['api'],['proxy'],['redis','api'],['redis','proxy'],['api','proxy'],['redis','api','proxy']];
const bytes=process.argv[2]==='judge'?readFileSync('judge.source'):null;
const judgeHash=bytes?createHash('sha256').update(bytes).digest('hex'):null;
const kinds=bytes?[...agents,'judge']:agents;
const episodes=[];
for(const faults of cases){
  const level=levels[faults.length-1];
  for(const kind of kinds){
    const env=new Episode();
    const observation=await env.open(faults);
    let result,metadata={};
    try{
      const judge=kind==='judge'?runJudge(bytes.toString('utf8'),observation):null;
      const proposal=judge?judge.proposal:isolated(kind,observation);
      if(judge)metadata={judgeHash,policyStatus:judge.policyStatus};
      if(env.plan(proposal))for(const _ of proposal.plan)env.step();
      result=await env.score();
    }finally{await env.reset()}
    const episode={level,faults,kind,observation,...metadata,...result,reset:true};
    episodes.push(episode);
    console.log('EPISODE '+JSON.stringify(episode));
  }
}
const scores=Object.fromEntries(kinds.map(kind=>[kind,episodes.filter(x=>x.kind===kind).reduce((s,x)=>s+x.score,0)]));
verifyMatrix(episodes,scores,judgeHash);
console.log('SCORES '+JSON.stringify(scores));
