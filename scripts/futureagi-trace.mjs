import {randomUUID} from 'node:crypto';
import {loadProjectEnv} from './project-env.mjs';
import {forecast,providerMode} from '../arena/advisor.mjs';
import {startTrace} from '../arena/observe.mjs';

// Synthetic forecast only. Never claim a sandbox run or log an API response.
const {env}=await loadProjectEnv({localOnly:true});
const mode=providerMode(env);
if(!mode.future||!mode.llm){
  console.log(JSON.stringify({status:'MISSING_CONFIGURATION',...mode}));
  process.exitCode=2;
}else{
  try{
    const trace=await startTrace({id:randomUUID(),env});
    let result,receipt;
    try{
      result=await trace.step('predict',()=>forecast({maxmemory:'16mb',aof:'no',snapshots:''},{mib:23},env));
    }finally{receipt=await trace.finish()}
    const {status,provider,model,attempts}=result;
    console.log(JSON.stringify({status,provider,model,attempts,receipt}));
    if(status!=='RECEIVED'||!receipt.verified)process.exitCode=1;
  }catch{
    console.log(JSON.stringify({status:'TRACE_UNAVAILABLE',check:'Run node scripts/provider-check.mjs'}));
    process.exitCode=1;
  }
}
