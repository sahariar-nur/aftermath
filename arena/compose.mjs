import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

export function compose(args,input=''){
  const id=process.env.ARENA_ID;
  if(!/^af-[a-f0-9-]{36}$/.test(id??'')) throw Error('Not an isolated project');
  return execFileSync('docker',['compose','--env-file','/dev/null','-f','isolated.yml','-p',id,...args],
    {input,timeout:45000,maxBuffer:65536,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
}

const probe=`
const [key,value]=process.argv.slice(2);
const method=value?'POST':'GET';
const url='http://proxy:8000/'+(value?'set':key?'get/'+key:'health');
(async()=>{
  const response=await fetch(url,{method,signal:AbortSignal.timeout(3800),
    ...(value?{headers:{'Content-Type':'application/json'},body:JSON.stringify({key,value})}:{})});
  const data=await response.json();
  console.log(JSON.stringify({status:response.status,value:data.value,key:data.key,health:data.status==='OK'}));
})().catch(e=>console.log(JSON.stringify({status:null,error:e.name})));
`;
export function request(key='',value=''){
  return JSON.parse(compose(['exec','-T','api','node','-',key,value],probe));
}
export function directRead(key){
  return compose(['exec','-T','redis','redis-cli','--raw','GET',key]);
}
export async function ready(){
  for(let n=0;n<20;n++){
    const reply=request();
    if(reply.status===200 && reply.health)return;
    await wait(500);
  }
  throw Error('No healthy route');
}
