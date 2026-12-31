import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {investigate} from './decision.mjs';
import {verifyMatrix} from './verify.mjs';
import {options,parseFaults} from './rescue.mjs';
import {callProviders,models} from '../dist/providers.js';

// Immutable, independently replayed memory. A judge supplies no executable
// content here. Only the actions and unresolved service names cross the boundary.
export function recall(raw,faults){
  const sha256=createHash('sha256').update(raw).digest('hex');
  assert.equal(sha256,'4eff7fc203f665e194f350f50954d7f7f0c5802212cecbd3c7dcba521decad87');
  const {id,episodes,scores,judgeHash}=JSON.parse(raw);
  verifyMatrix(episodes,scores,judgeHash);
  const failed=episodes.filter(r=>!r.refused&&!r.score&&r.faults.join()===faults.join())
    .sort((a,b)=>b.executed.length-a.executed.length)[0];
  assert.ok(failed);
  return {id,sha256,episode:episodes.indexOf(failed)+1,executed:failed.executed,
    unresolved:faults.filter(k=>failed.states[k]!=='running')};
}

export function prepare(input,raw,files){
  const faults=parseFaults(input),facts=investigate(files);
  assert.ok(facts.redisDependency&&facts.route==='http://api:3000');
  return {faults,memory:recall(raw,faults),facts};
}

export async function nominate(strategy,groqKey,fetchImpl){
  if(!groqKey?.trim())return {first:null,status:'KEYLESS'};
  const choices=options(strategy.faults);
  const {executed,unresolved}=strategy.memory;
  const prompt='Recover a disposable proxy -> API -> Redis stack without losing a key. '+
    'Planned faults (Redis paused, others stopped): '+strategy.faults.join(', ')+
    '. A verified prior failure tried '+(executed.join(', ')||'nothing')+' and left '+unresolved.join(', ')+
    ' down. Propose only the first action. Return exactly one of '+choices.join(', ')+'.';
  const {result,attempts}=await callProviders(prompt,{groqKey,fetchImpl,timeoutMs:8000,validate:x=>choices.includes(x)});
  return {first:result?.text??null,status:result?'RECEIVED':'UNAVAILABLE',model:models.groq,
    attempts:attempts.filter(a=>a.provider==='groq')};
}
