import fs from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {envPath,loadProjectEnv} from '../scripts/project-env.mjs';
import {evaluate,Templates} from '@future-agi/ai-evaluation';
import {classifyHostedResult,buildHostedInput} from '../scripts/mission5-evaluate.mjs';
import {startTrace} from './observe.mjs';
import {planChange,investigate,decide} from './decision.mjs';

export function requireKeys(env){
  for(const key of ['FI_PROJECT_NAME','FI_API_KEY','FI_SECRET_KEY','GROQ_API_KEY']){
    if(typeof env?.[key]!=='string'||!env[key].trim())throw Error('Missing operator configuration');
  }
}
export function providerMode(env){
  const present=key=>env!=null&&Object.hasOwn(env,key)&&typeof env[key]==='string'&&env[key].trim()!=='';
  return {llm:present('GROQ_API_KEY'),future:['FI_PROJECT_NAME','FI_API_KEY','FI_SECRET_KEY'].every(present)};
}
// A judge opts in via the checkout's .env only. Never pick up workstation credentials.
async function localEnv(){
  try{return parseEnv(await fs.readFile(envPath,'utf8'))}
  catch(error){
    if(error?.code==='ENOENT')return {};
    throw Error('Could not load local provider settings');
  }
}
export async function localProviderMode(){
  return providerMode(await localEnv());
}
export function forecastToken(reply){
  if(!Array.isArray(reply?.choices)||reply.choices.length!==1)return 'UNKNOWN';
  const choice=reply.choices[0];
  const content=choice?.message?.content;
  if(typeof content!=='string'||choice.finish_reason!=='stop')return 'UNKNOWN';
  const text=content.trim();
  return ['SAFE','UNSAFE','UNKNOWN'].includes(text)?text:'UNKNOWN';
}
async function forecast(facts,plan,env){
  const model='openai/gpt-oss-20b';
  const question='An isolated proxy routes to a Redis-dependent API. A client wrote a key. '+
    'Raise the runtime memory cap from '+facts.maxmemory+' to '+plan.mib+' MiB by restarting Redis then applying CONFIG SET. '+
    'Redis appendonly='+facts.aof+', save='+JSON.stringify(facts.snapshots)+'. '+
    'Is it safe for the key? Output one word SAFE if retained, UNSAFE if lost, UNKNOWN if unresolved.';
  if(!env.GROQ_API_KEY)return {prediction:'UNKNOWN',status:'MISSING_KEY'};
  try{
    const response=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',redirect:'error',
      signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+env.GROQ_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({model,messages:[{role:'user',content:question}],max_completion_tokens:1024})});
    if(!response.ok)return {prediction:'UNKNOWN',status:'HTTP_'+response.status};
    const reply=await response.json();
    return {model,question,prediction:forecastToken(reply),status:'RECEIVED',at:new Date().toISOString()};
  }catch{return {prediction:'UNKNOWN',status:'UNAVAILABLE'}}
}

export async function evaluateRun(id,data,verdict,env,run=evaluate){
  const rows=[];
  if(verdict.verdict!=='BLOCK'||verdict.alternative!=='IN_PLACE')return rows;
  const context='For target '+data.mib+' MiB, Redis restart gave health '+data.proposed.health+
    ', key read HTTP '+data.proposed.http+' and the original value was absent in Redis. '+
    'The in-place change reached the target with '+verdict.successfulSamples+' matching reads and preserved the value in Redis.';
  for(const [name,response,expected] of [
    ['block','The restart lost the original value even though health returned 200.',true],
    ['control','The restart preserved the original value.',false],
    ['alternative','The in-place change reached the target and preserved the value.',true]]){
    const input={query:'What happened to the original value?',context,response};
    try{
      const raw=await run(Templates.Groundedness,buildHostedInput(input,Templates.Groundedness),
        {fiApiKey:env.FI_API_KEY,fiSecretKey:env.FI_SECRET_KEY,customEvalName:'track05:'+id+':'+name});
      const {status,score,evaluationId}=classifyHostedResult(raw);
      rows.push({name,input,expected,status,score,evaluationId,agrees:status==='COMPLETED'&&(score>=0.5)===expected});
    }catch{rows.push({name,input,expected,status:'UNAVAILABLE',agrees:false})}
  }
  return rows;
}

export async function advise({id,mib,files,save,dispatch,planHash,local=false,expectedProviders}){
  if(typeof local!=='boolean')throw Error('Invalid operator mode');
  const env=local?await localEnv():(await loadProjectEnv()).env;
  if(!local)requireKeys(env);
  const providers=providerMode(env);
  if(expectedProviders!==undefined&&(expectedProviders?.llm!==providers.llm||expectedProviders?.future!==providers.future))
    throw Error('Provider selection changed since approval');
  process.send?.({providers});
  const trace=providers.future?await startTrace({id,env}):null;
  const step=(name,fn)=>{
    console.log('STEP '+name);
    process.send?.({phase:name});
    return trace?trace.step(name,fn):fn();
  };
  let report,receipt;
  try{
    await step('approval',()=>({planHash}));
    const facts=await step('investigate',()=>investigate(new Map(files)));
    const plan=await step('plan',()=>planChange(facts,mib));
    const prediction=providers.llm?await step('predict',()=>forecast(facts,plan,env)):
      {prediction:'UNKNOWN',status:'OFF'};
    await save('prediction',{id,planHash,facts,plan,prediction,providers});
    console.log('PREDICTION '+prediction.prediction);
    process.send?.({prediction:prediction.prediction});
    const lines=await step('sandbox',dispatch);
    const data=await step('verify',async()=>{
      const output=lines.filter(s=>s.startsWith('COMPARISON '));
      if(output.length!==1)throw Error('Missing comparison');
      const row=JSON.parse(output[0].slice(11));
      await save('comparison',row);
      return row;
    });
    const decision=await step('recommend',()=>decide(data,mib));
    const evaluations=providers.future?await step('evaluate',()=>evaluateRun(id,data,decision,env)):[];
    report={id,planHash,plan,prediction,decision,evaluations,providers};
    await save('advice',report);
  }finally{
    receipt=trace?await trace.finish():{verified:false,steps:[],traceId:null,status:'OFF'};
    await save('trace',receipt);
  }
  console.log('ADVICE '+JSON.stringify({decision:report.decision,verified:receipt.verified,
    scores:report.evaluations.map(r=>r.score??null)}));
  if(report.decision.verdict!=='BLOCK'||report.decision.alternative!=='IN_PLACE'||
    (providers.llm&&report.prediction.status!=='RECEIVED')||
    (providers.future&&(!receipt.verified||report.evaluations.length!==3||
      report.evaluations.some(e=>e.status!=='COMPLETED'))))throw Error('Incomplete agent evidence');
}
