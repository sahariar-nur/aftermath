import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {compose,directRead,ready,request} from './compose.mjs';
import {grade} from './reward.mjs';

const unit=2**20;
const token=()=>randomBytes(24).toString('hex');
const hash=value=>value?createHash('sha256').update(value).digest('hex'):null;
const redis=(...args)=>compose(['exec','-T','redis','redis-cli','--raw',...args]);
const limit=()=>{
  const match=/^maxmemory\r?\n(\d+)$/.exec(redis('CONFIG','GET','maxmemory'));
  assert.ok(match,'Cannot read memory limit');
  return Number(match[1]);
};
function setLimit(mib){
  assert.equal(redis('CONFIG','SET','maxmemory',String(mib*unit)),'OK');
  assert.equal(limit(),mib*unit);
}

export async function checkRead(key,expected,reply,direct){
  const observed=reply.key===key?reply.value:undefined;
  const {score}=await grade(observed,expected);
  return {http:reply.status,observedHash:hash(observed),directHash:hash(direct),
    preserved:reply.status===200 && score===1 && direct===expected,alk:score};
}

async function snapshot(key,expected){
  const health=request();
  const instance=/^run_id:([a-f0-9]{40})\r?$/m.exec(redis('INFO','server'));
  assert.ok(instance,'Missing Redis instance ID');
  const read=await checkRead(key,expected,request(key),directRead(key));
  return {at:Date.now(),limitBytes:limit(),instanceHash:hash(instance[1]),
    health:health.health?health.status:null,...read};
}

// A separate worker keeps probing while the operator waits for Compose.
// The intervals include CLI overhead and cannot prove continuous availability.
function sample({key,expected,done}){
  const samples=[];
  for(let i=0;i<50;i++){
    const last=Atomics.load(done,0)===1;
    const started=Date.now();
    if(i===1)parentPort.postMessage('ready');
    const reply=request(key);
    samples.push({started,finished:Date.now(),http:reply.status,
      match:reply.status===200 && reply.key===key && reply.value===expected});
    if(last){parentPort.postMessage(samples);return}
  }
  throw Error('Probe budget exhausted');
}

async function trial(key,expected,change){
  const done=new Int32Array(new SharedArrayBuffer(4));
  const worker=new Worker(new URL(import.meta.url),{workerData:{key,expected,done}});
  let started,finished,samples,failed;
  const exit=await new Promise(resolve=>{
    worker.once('error',()=>{failed=true});
    worker.once('exit',resolve);
    worker.on('message',async data=>{
      if(data!=='ready'){samples=data;return}
      started=Date.now();
      try{await change()}catch{failed=true}
      finally{finished=Date.now();Atomics.store(done,0,1)}
    });
  });
  assert.ok(!failed && !exit && samples?.length>=3,'Incomplete trial');
  assert.ok(samples[0].finished<=started && samples.at(-1).started>=finished);
  assert.ok(samples.some(s=>s.started<finished && s.finished>started));
  return {started,finished,samples,...await snapshot(key,expected)};
}

export async function compare(mib){
  assert.ok(Number.isInteger(mib) && mib>=17 && mib<=32,'Invalid memory target');
  assert.equal(process.platform,'linux');
  if(process.env.AF_LOCAL_DOCKER!=='1')
    assert.equal(hash(process.env.CODESPACE_NAME),'23c0ac4f78baa827e9e26a6b82409b8a091d123a26c711f3f1b75d05480cde8f');
  assert.match(process.env.ARENA_ID,/^af-[a-f0-9-]{36}$/);
  assert.equal(process.cwd(),'/tmp/'+process.env.ARENA_ID);
  const key=token(),expected=token();
  await ready();
  assert.equal(limit(),16*unit);
  assert.equal(redis('DBSIZE'),'0');
  try{
    assert.equal(request(key,expected).status,200);
    const baseline=await snapshot(key,expected);
    assert.ok(baseline.preserved && baseline.health===200);
    console.log('AF_PHASE inplace');
    const alternative=await trial(key,expected,()=>setLimit(mib));
    setLimit(16);
    assert.ok((await snapshot(key,expected)).preserved,'Cannot restore identical baseline');
    console.log('AF_PHASE restart');
    const proposed=await trial(key,expected,async()=>{
      compose(['restart','-t','5','redis']);
      for(let i=0;i<20;i++){
        try{if(redis('PING')==='PONG')break}catch{/* Redis is still starting. */}
        await wait(250);
      }
      setLimit(mib);
    });
    return {mib,expectedHash:hash(expected),baseline,alternative,proposed,reset:true};
  }finally{
    setLimit(16);
    redis('DEL',key);
    assert.equal(redis('DBSIZE'),'0');
    await ready();
  }
}

if(!isMainThread)sample(workerData);
else if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,3);
    assert.match(process.argv[2],/^(?:1[7-9]|2\d|3[0-2])$/);
    console.log('COMPARISON '+JSON.stringify(await compare(Number(process.argv[2]))));
  }catch(error){
    // Child process errors can include synthetic data. Publish a source position only.
    console.error(error.stack?.match(/compare\.mjs:\d+:\d+/)?.[0]??'COMPARISON_FAILED');
    process.exitCode=1;
  }
}
