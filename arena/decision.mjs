import {parse} from 'yaml';
import {createHash} from 'node:crypto';

const digest=value=>createHash('sha256').update(value).digest('hex');
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const limit=1024*1024;
export function investigate(files){
  function cite(name,pattern){
    const source=files.get(name);
    const line=source.toString().split('\n').findIndex(s=>pattern.test(s))+1;
    if(!line)throw Error('Missing dependency evidence');
    return {file:'arena/'+name,line,sha256:digest(source)};
  }
  const config=parse(files.get('isolated.yml').toString()).services;
  const args=config.redis.command;
  const option=k=>args.includes(k)?args[args.indexOf(k)+1]:null;
  return {
    route:parse(files.get('routes.yml').toString()).http.services.api.loadBalancer.servers[0].url,
    redisDependency:config.api.depends_on?.redis?.condition==='service_healthy',
    maxmemory:option('--maxmemory'),aof:option('--appendonly'),snapshots:option('--save'),
    sources:[cite('isolated.yml',/--maxmemory/),cite('routes.yml',/http:\/\/api:/),
      cite('api/server.js',/await client\.get/),cite('api/redis-client.js',/host: 'redis'/)]
  };
}
export function planChange(facts,mib){
  if(!Number.isInteger(mib)||mib<17||mib>32||facts.route!=='http://api:3000'||
    !facts.redisDependency||facts.maxmemory!=='16mb'||facts.aof!=='no'||facts.snapshots!=='')
    throw Error('Unsupported change or incomplete evidence');
  return {mib,proposed:'restart then set',alternative:'set in place',scope:'volatile sandbox only'};
}
export function decide(data,mib){
  const unknown={verdict:'UNKNOWN',alternative:'UNKNOWN',apply:false};
  if(!Number.isInteger(mib)||mib<17||mib>32||!data||data.mib!==mib||
    !valid(data.expectedHash)||data.reset!==true)return unknown;
  const {baseline:b,proposed:p,alternative:a}=data;
  const intact=x=>x?.health===200&&x.http===200&&x.observedHash===data.expectedHash&&
    x.directHash===data.expectedHash&&x.preserved===true&&x.alk===1&&valid(x.instanceHash);
  if(!intact(b)||b.limitBytes!==16*limit||!valid(p?.instanceHash)||b.instanceHash===p.instanceHash||
    p.limitBytes!==mib*limit||p.health!==200||p.http!==404||p.preserved!==false||
    p.alk!==0||p.observedHash!==null||p.directHash!==null)return unknown;
  const reads=a?.samples;
  const verified=intact(a)&&a.limitBytes===mib*limit&&a.instanceHash===b.instanceHash&&
    Array.isArray(reads)&&reads.length>=3&&Number.isSafeInteger(a.started)&&Number.isSafeInteger(a.finished)&&
    a.started<a.finished&&reads.every((s,i)=>Number.isSafeInteger(s?.started)&&Number.isSafeInteger(s.finished)&&
      s.started<s.finished&&(!i||reads[i-1]?.finished<=s.started)&&s.http===200&&s.match===true)&&
    reads[0]?.finished<=a.started&&reads.at(-1)?.started>=a.finished&&
    reads.some(s=>s?.started<a.finished&&s.finished>a.started);
  return {verdict:'BLOCK',alternative:verified?'IN_PLACE':'UNKNOWN',apply:false,
    successfulSamples:verified?reads.length:null,
    evidence:['comparison.json#/baseline','comparison.json#/proposed','comparison.json#/alternative']};
}
