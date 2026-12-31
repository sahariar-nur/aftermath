import {createHash} from 'node:crypto';
import {loadProjectEnv} from '../scripts/project-env.mjs';
import {callProviders,completionText,models} from '../dist/providers.js';
import {evaluate,Templates} from '@future-agi/ai-evaluation';
import {classifyHostedResult,buildHostedInput} from '../scripts/mission5-evaluate.mjs';
import {startTrace} from './observe.mjs';
import {planChange,investigate,decide} from './decision.mjs';

const validToken=text=>['SAFE','UNSAFE','UNKNOWN'].includes(text);

export function providerMode(env){
  const present=key=>env!=null&&Object.hasOwn(env,key)&&typeof env[key]==='string'&&env[key].trim()!=='';
  const order=Object.keys(models).filter(name=>present(name.toUpperCase()+'_API_KEY'));
  return {llm:order.length>0,order,future:['FI_PROJECT_NAME','FI_API_KEY','FI_SECRET_KEY'].every(present)};
}
export function requireKeys(env){
  const mode=providerMode(env);
  if(!mode.llm||!mode.future)throw Error('Missing operator configuration');
}
function projectSelector(env){
  if(!providerMode(env).future)return null;
  return createHash('sha256').update(JSON.stringify([env.FI_PROJECT_NAME,env.FI_PROJECT_ID??null])).digest('hex');
}
export async function localProviderPlan(strict=false){
  const {env}=await loadProjectEnv({localOnly:true});
  if(strict)requireKeys(env);
  return {providers:providerMode(env),projectSelector:projectSelector(env)};
}
export async function localProviderMode(){
  return (await localProviderPlan()).providers;
}
export function forecastToken(reply){
  const text=completionText(reply);
  return validToken(text)?text:'UNKNOWN';
}
export async function forecast(facts,plan,env,fetchImpl){
  const question='An isolated proxy routes to a Redis-dependent API. A client wrote a key. '+
    'Raise the runtime memory cap from '+facts.maxmemory+' to '+plan.mib+' MiB by restarting Redis then applying CONFIG SET. '+
    'Redis appendonly='+facts.aof+', save='+JSON.stringify(facts.snapshots)+'. '+
    'Is it safe for the key? Output one word SAFE if retained, UNSAFE if lost, UNKNOWN if unresolved.';

  const {result,attempts}=await callProviders(question,{
    groqKey:env.GROQ_API_KEY,nvidiaKey:env.NVIDIA_API_KEY,validate:validToken,fetchImpl
  });
  if(!result)return {prediction:'UNKNOWN',status:'UNAVAILABLE',attempts};
  const {model,provider,text:prediction}=result;
  return {provider,model,question,prediction,status:'RECEIVED',attempts,at:new Date().toISOString()};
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

export async function advise({id,mib,files,save,dispatch,planHash,local=false,expectedProviders,expectedProject}){
  if(typeof local!=='boolean')throw Error('Invalid operator mode');
  const env=(await loadProjectEnv({localOnly:true})).env;
  if(!local)requireKeys(env);
  const providers=providerMode(env);
  if(expectedProviders!==undefined&&(expectedProviders?.llm!==providers.llm||expectedProviders?.future!==providers.future||
    JSON.stringify(expectedProviders?.order)!==JSON.stringify(providers.order)))
    throw Error('Provider selection changed since approval');
  if(expectedProject!==undefined&&expectedProject!==projectSelector(env))
    throw Error('Future AGI project changed since approval');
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
    const {provider,model}=prediction;
    console.log('PREDICTION '+prediction.prediction+(provider?' via '+provider+' / '+model:' ('+prediction.status+')'));
    process.send?.({prediction:prediction.prediction,provider,model});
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
  console.log('Avoid the restart. It lost the key despite a healthy status. The temporary in-place change kept the value across '+
    report.decision.successfulSamples+' sampled reads. Nothing was deployed.');
}
