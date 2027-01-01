import {execFile} from 'node:child_process';
import {lstat} from 'node:fs/promises';
import {watchProgress} from './progress.mjs';
import {feed} from './bridge.mjs';

// The caller has consumed the terminal approval. No credentials or Docker
// context variables cross into the disposable worker.
export async function localRun({id,script,onState,onModel}){
  if(process.platform!=='linux'||!/^\w{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)||
      typeof script!=='string'||!script.includes('export ARENA_ID=af-'+id+'\n'))
    throw Error('Invalid local trial');
  if(!(await lstat('/var/run/docker.sock')).isSocket())throw Error('Local Docker required');
  onState('local Linux Docker');
  const result=await new Promise(resolve=>{
    const child=execFile('/bin/bash',['-s'],{cwd:'/tmp',env:{PATH:process.env.PATH,HOME:'/tmp'},
      timeout:1630000,maxBuffer:1024*1024},(error,stdout)=>{
      resolve({exitCode:!completed()?125:error?(Number.isInteger(error.code)?error.code:125):0,stdout});
    });
    watchProgress(child.stdout,onState);
    child.stdin.on('error',()=>{});
    const completed = feed(child,script,onModel);
  });
  if(!result.exitCode){
    const remain=await lstat('/tmp/af-'+id).catch(e=>{if(e.code!=='ENOENT')throw e});
    if(remain||!result.stdout.trim().endsWith('RESIDUAL 0\nCOMPLETE'))throw Error('Local cleanup unverified');
    onState('local cleanup verified');
  }else onState('local exit '+result.exitCode);
  return result;
}
