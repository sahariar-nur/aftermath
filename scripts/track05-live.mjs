import {createServer} from 'node:http';
import {fork,execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readRegular} from '../dist/storage.js';
import {parse} from 'yaml';
import {investigate,planChange,decide} from '../arena/decision.mjs';
import {models} from '../dist/providers.js';
import {localProviderMode} from '../arena/advisor.mjs';
import {stages} from '../arena/progress.mjs';
import {parseFaults,options,verifyRecovery} from '../arena/rescue.mjs';
import {prepare} from '../arena/recall.mjs';
import assert from 'node:assert/strict';

const git=(...args)=>execFileSync('git',args);
const commit=git('rev-parse','HEAD').toString().trim();
const local=process.platform==='linux';
const providers=await localProviderMode();
function topology(){
  const files=new Map(['isolated.yml','routes.yml','api/server.js','api/redis-client.js'].map(name=>
    [name,git('show',commit+':arena/'+name)]));
  const facts=investigate(files);
  planChange(facts,17);
  const {services}=parse(files.get('isolated.yml').toString());
  assert.match(services.proxy.image,/^traefik:/);
  assert.match(services.redis.image,/^redis:/);
  assert.equal(services.api.depends_on.redis.condition,'service_healthy');
  return {nodes:['proxy','api','redis'].map((id,i)=>({id,name:['Traefik','Node.js API','Redis'][i]})),
    edges:[{from:'proxy',to:new URL(facts.route).hostname},{from:'api',to:'redis'}]};
}
const graph=topology();
const assets=new Map();
for(const [name,digest] of [
  ['three.module.js','c8211c69345d2e9949dc7a8ac969380497aa0600a5a8ac6a459c8cd02dd9cb8a'],
  ['three.core.js','eb077d2417f61d3e6d9264c317cabc4ea35769ed6b0ab533067292a550784c20']
]){
  const data=await readFile(new URL('../node_modules/three/build/'+name,import.meta.url));
  assert.equal(createHash('sha256').update(data).digest('hex'),digest);
  assets.set('/'+name,['text/javascript',data]);
}
for(const name of ['live.html','live.css','live.js','city.js','fallback.js','space-grotesk.woff2']){
  const type={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2'}[name.split('.').pop()];
  assets.set(name==='live.html'?'/':'/'+name,[type,await readRegular(fileURLToPath(new URL('../web/'+name,import.meta.url)))]);
}

async function summary(state){
  const {id,mib}=state;
  assert.match(id,/^[0-9a-f-]{36}$/);
  const read=async name=>JSON.parse(String(await readRegular(fileURLToPath(
    new URL('../artifacts/track05/'+id+'/'+name+'.json',import.meta.url)))));
  const [result,plan,claim]=await Promise.all(['result','plan','claim'].map(read));
  for(const row of [claim,result,plan]){
    assert.equal(row.id,id);
    assert.equal(row.planHash,plan.planHash);
    assert.equal(row.commit,commit);
  }
  assert.equal(result.exitCode,0);
  assert.equal(result.states.at(-1),local?'local cleanup verified':'shutdown verified');
  assert.equal(plan.manifest.codespace===null,local);
  assert.ok(result.lines.includes('RESIDUAL 0')&&result.lines.at(-1)==='COMPLETE');
  if(state.faults){
    const recovery=await read('rescue'),selection=await read('proposal');
    const files=new Map(['isolated.yml','routes.yml','api/server.js','api/redis-client.js'].map(name=>
      [name,git('show',commit+':arena/'+name)]));
    const strategy=prepare(state.faults,git('show',commit+':docs/track05/tournament-49.json'),files);
    assert.deepEqual(recovery.strategy,strategy);
    assert.deepEqual(plan.manifest.strategy,strategy);
    assert.deepEqual(state.providers,plan.manifest.providers);
    assert.equal(recovery.commit,commit);
    assert.equal(recovery.id,id);
    assert.equal(recovery.planHash,plan.planHash);
    assert.deepEqual(recovery.proposal,selection.proposal);
    const {proposal,record}=recovery;
    const first=proposal.first;
    if(first!==null){
      assert.ok(state.providers.llm&&options(strategy.faults).includes(first));
      assert.equal(proposal.model,models.groq);
      assert.equal(proposal.status,'RECEIVED');
    }
    assert.equal(selection.scriptHash,plan.manifest.permittedScriptHashes[first??'offline']);
    assert.ok(result.lines.includes('RESCUE '+JSON.stringify(record)));
    const verdict=verifyRecovery(record,{...strategy,first});
    assert.equal(recovery.verdict,verdict);
    return {phase:'complete',recovery:{verdict,record,memory:strategy.memory,first,
      status:proposal.status,model:first?models.groq:null}};
  }
  const [advice,comparison,trace]=await Promise.all(['advice','comparison','trace'].map(read));
  assert.equal(advice.id,id);
  assert.equal(advice.planHash,plan.planHash);
  assert.deepEqual(plan.manifest.providers,advice.providers);
  assert.deepEqual(state.providers,advice.providers);
  assert.ok(result.lines.includes('COMPARISON '+JSON.stringify(comparison)));
  const decision=decide(comparison,mib);
  assert.deepEqual(advice.decision,decision);
  assert.equal(advice.plan.mib,mib);
  if(advice.providers.future){
    assert.equal(trace.verified,true);
    assert.equal(advice.evaluations.length,3);
    assert.ok(advice.evaluations.every(row=>row.status==='COMPLETED'));
  }else{
    assert.deepEqual(trace,{status:'OFF',verified:false,traceId:null,steps:[]});
    assert.deepEqual(advice.evaluations,[]);
  }
  if(!advice.providers.llm)assert.deepEqual(advice.prediction,{prediction:'UNKNOWN',status:'OFF'});
  assert.equal(advice.prediction.prediction,state.prediction);
  assert.equal(advice.prediction.provider,state.provider);
  assert.equal(advice.prediction.model,state.model);
  const evaluations=advice.evaluations.map(({name,status,score,agrees})=>({name,status,score,agrees}));
  return {comparison,decision,trace,evaluations,phase:'complete'};
}

const idle=(selection=providers)=>({phase:'idle',commit,providers:selection,...graph});
export function liveServer(port=4185){
  let state=idle(),busy=false;
  function launch({mib,faults}){
    busy=true;
    state={...idle(state.providers),mib,faults,startedAt:Date.now(),phase:'approval'};
    const args=faults?['rescue',faults]:['compare',String(mib)];
    const child=fork(fileURLToPath(new URL('../arena/operator.mjs',import.meta.url)),args,
      {stdio:['inherit','inherit','inherit','ipc'],execArgv:[]});
    child.on('message',message=>{
      if(typeof message.providers?.llm==='boolean'&&typeof message.providers?.future==='boolean')
        state.providers=message.providers;
      if(message.commit===commit && /^[0-9a-f-]{36}$/.test(message.id))state.id=message.id;
      if(Object.hasOwn(stages,message.phase)||['investigate','planningRepair','plan','predict','sandbox','stopping','verify','recommend','evaluate'].includes(message.phase))
        state.phase=message.phase;
      if(['SAFE','UNSAFE','UNKNOWN'].includes(message.prediction)){
        state.prediction=message.prediction;
        if(Object.hasOwn(models,message.provider)&&models[message.provider]===message.model){
          state.provider=message.provider;
          state.model=message.model;
        }
      }
    });
    child.on('error',()=>{state.error='Operator unavailable'});
    child.once('close',async code=>{
      try{
        assert.equal(code,0);
        Object.assign(state,await summary(state));
      }catch{
        state.phase='failed';
        state.error='No verified result. Check terminal output and cleanup before retrying.';
      }finally{busy=false}
    });
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    const host='127.0.0.1:'+req.socket.localPort;
    const end=code=>res.writeHead(code).end();
    if(req.headers.host!==host)return end(403);
    if(req.method==='GET'){
      if(req.url==='/state')return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(state));
      const asset=assets.get(req.url);
      if(!asset)return end(404);
      return res.writeHead(200,{'Content-Type':asset[0]}).end(asset[1]);
    }
    if(req.method!=='POST'||!['/run','/reset'].includes(req.url))return end(405);
    if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return end(403);
    if(!/^\d{1,2}$/.test(req.headers['content-length']??''))return end(413);
    let data;
    try{let body='';for await(const chunk of req)body+=chunk;data=JSON.parse(body)}catch{return end(400)}
    if(!data||typeof data!=='object'||Array.isArray(data))return end(400);
    if(busy)return end(409);
    if(req.url==='/reset'){
      if(Object.keys(data).length||!['failed','complete'].includes(state.phase))return end(409);
      try{state=idle(await localProviderMode())}catch{return end(500)}
    }else{
      if(Object.keys(data).join()==='faults'){
        try{if(parseFaults(data.faults).join(',')!==data.faults)return end(400)}
        catch{return end(400)}
      }else if(Object.keys(data).join()!=='mib'||!Number.isInteger(data.mib)||data.mib<17||data.mib>32)return end(400);
      if(state.phase!=='idle')return end(409);
      if(!process.stdin.isTTY||!process.stdout.isTTY)return end(503);
      try{launch(data)}catch{busy=false;state={...idle(),phase:'failed'};return end(503)}
    }
    return end(202);
  });
  return server.listen(port,'127.0.0.1');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  console.log('Forecast '+(providers.order.join(' → ')||'off')+' | Hosted Future AGI '+(providers.future?'on':'off')+' | Local ALK scoring on');
  liveServer().on('listening',()=>console.log('Live operator http://127.0.0.1:4185/'));
}
