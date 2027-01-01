// Operator-side transport. The caller consumes the exact human approval first.
import {execFile} from 'node:child_process';
import {access} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {authorizedCodespace} from '../dist/mission6.js';
import {watchProgress} from './progress.mjs';
import {feed} from './bridge.mjs';

const repo='sahariar-nur/aftermath';
const name=authorizedCodespace();
const cwd=path.resolve('D:/AFTERMATH');
const gh=path.join(cwd,'tools','gh','bin','gh.exe');
const key=path.join(homedir(),'.ssh','codespaces.auto');

// Never forward CLI stderr, raw command errors, credentials or partial output.
function run(file,args,timeout=20000,input='',progress,onModel){
  return new Promise(resolve=>{
    const child=execFile(file,args,{
      cwd,timeout,maxBuffer:1024*1024,windowsHide:true,
      env:{...process.env,GH_HOST:'github.com',GH_NO_UPDATE_NOTIFIER:'1',GH_PROMPT_DISABLED:'1'}
    },(error,stdout)=>{
      const exitCode=!completed()?125:error ? (Number.isInteger(error.code)?error.code:125) : 0;
      resolve({exitCode,stdout:exitCode===125?'':stdout});
    });
    if(progress)watchProgress(child.stdout,progress);
    child.stdin.on('error',()=>{}); // Connection failure is reported by execFile.
    const completed = feed(child,input,onModel);
  });
}

async function state(){
  const result=await run(gh,['api','user/codespaces/'+name,'--jq','[.name,.state]']);
  if(result.exitCode)return 'Unavailable';
  const [actual,status]=JSON.parse(result.stdout);
  if(actual!==name)throw Error('Unexpected Codespace identity');
  return status;
}

function ssh(command,timeout,input,progress,onModel){
  return run(gh,['codespace','ssh','-c',name,'--','-T','-F','none','-i',key,
    '-o','IdentitiesOnly=yes','-o','BatchMode=yes','-o','UpdateHostKeys=no',
    '-o','UserKnownHostsFile=none',command],timeout,input,progress,onModel);
}

async function shutdown(report){
  for(let attempt=0;attempt<12;attempt++){
    const status=await state();
    if(status==='Shutdown'){report('shutdown verified');return}
    if(attempt%3===0 && status!=='ShuttingDown'){
      await run(gh,['codespace','stop','-c',name],60000);
    }
    await delay(5000);
  }
  throw Error('Codespace shutdown unverified');
}

export async function transport({id,script,onState,onModel}){
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(id)||typeof script!=='string'||!script||script.includes('\0'))
    throw Error('Invalid transport input');
  const report=message=>{try{onState?.(message)}catch{/* Never interrupt shutdown. */}};
  if(process.platform!=='win32'||process.cwd().toLowerCase()!==cwd.toLowerCase())
    throw Error('Expected D:/AFTERMATH operator checkout');
  for(const flags of [[],['--push']]){
    const remote=await run('git',['remote','get-url',...flags,'--all','origin']);
    if(remote.exitCode||remote.stdout.trim().replace(/\.git$/,'')!=='https://github.com/'+repo)
      throw Error('Unexpected AFTERMATH origin');
  }
  const identity=await run(gh,['api','repos/'+repo,'--jq','[.full_name,.visibility]']);
  if(identity.exitCode||JSON.stringify(JSON.parse(identity.stdout))!==JSON.stringify([repo,'public']))
    throw Error('Public AFTERMATH identity unverified');
  await Promise.all([access(key),access(key+'.pub')]);
  if(!['Shutdown','Available','Starting'].includes(await state()))throw Error('Codespace unavailable');
  try{
    for(let n=1;n<=5;n++){
      report('SSH readiness '+n+'/5');
      const probe=await ssh('cd /tmp && true',90000);
      if(!probe.exitCode && await state()==='Available'){
        report('Codespace verified, dispatching once');
        const command='cd /tmp && test "${CODESPACE_NAME:-'+name+'}" = '+name+
          ' && CODESPACE_NAME='+name+' bash -s';
        // A broken connection leaves execution uncertain. Never retry this call.
        const result=await ssh(command,1680000,script,report,onModel);
        report('remote exit '+result.exitCode);
        return result;
      }
      if(n<5)await delay(6000);
    }
    throw Error('SSH readiness failed before dispatch');
  }finally{
    report('stopping Codespace');
    await shutdown(report);
  }
}
