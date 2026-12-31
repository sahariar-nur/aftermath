import {loadProjectEnv,envPath} from './project-env.mjs';
import {callProviders,models} from '../dist/providers.js';
import {checkProject} from '../arena/observe.mjs';

const {env}=await loadProjectEnv({localOnly:true});
console.log('Reading only '+envPath);
const prompt='Reply with exactly OK.';
const report=row=>{
  console.log(JSON.stringify(row));
  if(!['PASS','VERIFIED','OFF'].includes(row.status))process.exitCode=1;
};
for(const provider of Object.keys(models)){
  const key=env[provider.toUpperCase()+'_API_KEY']?.trim();
  if(!key){report({provider,status:'OFF'});continue}
  const {attempts}=await callProviders(prompt,{[provider+'Key']:key,validate:text=>text==='OK'});
  const calls=attempts.filter(a=>a.provider===provider);
  report({...calls.at(-1),calls:calls.length});
}

// This legacy diagnostic is independent of the two-provider forecast chain.
async function gemini(){
  const model='gemini-3.5-flash-lite';
  if(!env.GEMINI_API_KEY?.trim())return {status:'OFF'};
  try{
    const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{'x-goog-api-key':env.GEMINI_API_KEY,'content-type':'application/json'},
      body:JSON.stringify({contents:[{parts:[{text:prompt}]}]})
    });
    if(!response.ok)return {model,status:'HTTP_'+response.status};
    const {candidates}=await response.json();
    const parts=candidates?.[0]?.content?.parts;
    const valid=Array.isArray(candidates)&&candidates.length===1&&candidates[0].finishReason==='STOP'&&
      Array.isArray(parts)&&parts.length===1&&parts[0]?.text?.trim()==='OK';
    return {model,status:valid?'PASS':'INVALID_RESPONSE'};
  }catch(error){return {model,status:error?.name==='TimeoutError'?'TIMEOUT':'UNAVAILABLE'}}
}
report({provider:'gemini',...await gemini()});
const configured=['FI_API_KEY','FI_SECRET_KEY','FI_PROJECT_NAME'].some(key=>env[key]?.trim());
report({provider:'futureagi',check:'project',status:configured?(await checkProject(env)).status:'OFF'});
