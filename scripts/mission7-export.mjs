// Run after npm run build. The default only verifies the tracked public projection.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { readRegular, store } from '../dist/storage.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const sequence = '8d8c8f1a-ef4d-45fc-8c41-be930c6c67fe';
const directory = root + 'artifacts/mission-006/' + sequence + '/';
const runner = 'scripts/mission6-demo.sh';
const sourceCommit = 'b14f9210bafe140dbc7ae0b05483a535ab53bae4';
// Keep the recorded digest on the archived replay. Only the runner's workspace guard changed.
const currentRunnerHash = '01cf7fa9d4e2c51676b3bdd990f72d829245a212e8c2c9a46918d38650ff1be3';
const scriptHash = '22c7185ab523bfe37c9c45387916f9b660b3cccfc6a117d76bb1d2662422f852';
const summaryHash = 'b3bb66a9f4a171e98ad56a811fd906458cde6f5e9e34f8a7c7dc928e289847c0';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function graph(bytes) {
  assert.equal(sha(bytes), currentRunnerHash, 'runner differs from the reviewed file');
  const lines = String(bytes).split('\n');
  const block = marker => parse(lines.slice(
    lines.findIndex(line => line.endsWith("<<'" + marker + "'")) + 1, lines.indexOf(marker)
  ).join('\n'), {merge:true});
  const {services} = block('COMPOSE');
  const {http} = block('ROUTES');
  const target = new URL(http.services[http.routers.api.service].loadBalancer.servers[0].url);
  assert.equal(target.hostname,'api');
  assert.equal(services.api.depends_on.redis.condition,'service_healthy');
  assert.match(services.proxy.image,/^traefik:/);
  assert.match(services.redis.image,/^redis:/);
  return {
    nodes: [
      {id:'proxy', name:'Traefik', source:runner + ':62-67'},
      {id:target.hostname, name:'Node.js API', source:runner + ':23-29,55-61'},
      {id:'redis', name:'Redis', source:runner + ':68-76'}
    ],
    edges: [
      {from:'proxy',to:target.hostname,source:runner + ':31-42,66-67'},
      {from:target.hostname,to:'redis',source:runner + ':60-61'}
    ]
  };
}

// Project explicit scalar fields only. Never copy log text, headers or response bodies.
export function projectRun(bytes, id, hash, index) {
  assert.equal(sha(bytes), hash, 'run log hash mismatch');
  const lines = String(bytes).split('\n');
  const startedAt = new Date(lines[0]).toISOString();
  assert.equal(lines[1], 'prediction=healthy GET 200, redis offline GET timeout, recovered GET 200');
  assert.ok(lines[50].startsWith(id + '-redis-1') && lines[50].includes('Exited (0)'), 'missing Redis exit');
  assert.equal(lines[159], 'run=' + index + ' id=' + id + ' comparison=CONFIRMED residual_resources=0');
  assert.equal(lines.filter(line=>line.startsWith('{"phase":')).length,10,'unexpected probe count');
  function probe(line,phase,path,status) {
    const event = JSON.parse(lines[line-1]);
    assert.deepEqual([event.phase,event.path,event.status],[phase,path,status], 'bad probe at line ' + line);
    assert.ok(Number.isSafeInteger(event.elapsedMs) && event.elapsedMs >= 0,'invalid duration');
    return event;
  }
  function healthy(line,phase) {
    const health = probe(line,phase,'/health',200);
    assert.equal(health.data.status,'OK');
    return health;
  }
  function readBack(line,phase) {
    const health = healthy(line,phase);
    const empty = probe(line+1,phase,'/get/m6',404);
    assert.equal(empty.data.error,'Key "m6" not found.');
    probe(line+2,phase,'/set',200);
    const read = probe(line+3,phase,'/get/m6',200);
    assert.deepEqual(read.data,{key:'m6',value:id+'-'+phase},'cross-run value or stale read');
    return {health,empty,read};
  }
  const before = readBack(42,'baseline');
  const health = healthy(52,'outage');
  const outage = probe(53,'outage','/get/m6',undefined);
  assert.equal(outage.error,'TimeoutError');
  const after = readBack(56,'recovery');
  const times = [startedAt,before.health.data.timestamp,health.data.timestamp,after.health.data.timestamp].map(Date.parse);
  assert.ok(times.every((time,i)=>Number.isFinite(time) && (!i || time>times[i-1])),'invalid probe order');
  return {
    id,startedAt,hash,source:id+'.log:42-59,160',
    baseline:before.read.status,baselineMs:before.read.elapsedMs,emptyBeforeWrite:before.empty.status,
    outage:null,outageError:outage.error,outageHealth:health.status,outageMs:outage.elapsedMs,
    recovery:after.read.status,recoveryMs:after.read.elapsedMs,emptyAfterRestart:after.empty.status,
    residualResources:0
  };
}

export async function exportReplay() {
  const summary = await readRegular(directory+'runtime2.log',262144);
  assert.equal(sha(summary),summaryHash,'unrecognized recovery capture');
  const lines = String(summary).split('\n');
  assert.equal(lines[19],'cleanup_exit=0');
  const runs = [];
  for (let index=1;index<=3;index++) {
    const row = 11 + (index-1)*2;
    const [,id] = /^run=\d id=(m6-[0-9a-f-]{36})$/.exec(lines[row]);
    assert.equal(lines[row],'run='+index+' id='+id);
    const filename = id+'.log';
    const hash = lines[row+1].slice(0,64);
    assert.equal(lines[row+1],hash+'  '+filename);
    const marker = lines.indexOf('LOG m6-'+sequence+'/'+filename);
    assert.ok(marker>19,'missing embedded log');
    const raw = await readRegular(directory+filename,262144);
    assert.ok(raw.equals(Buffer.from(lines[marker+1],'base64')),'embedded log differs');
    const run = projectRun(raw,id,hash,index);
    assert.ok(!runs.some(prev=>prev.id===id || prev.startedAt>=run.startedAt),'duplicate or unordered runs');
    runs.push(run);
  }
  return {kind:'replay',sourceCommit,scriptHash,summaryHash,...graph(await readRegular(root+runner)),runs};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = await exportReplay();
  const file = root+'web/replay.json';
  if (process.argv[2] === '--write') await store(file,Buffer.from(JSON.stringify(data,null,2)+'\n'),true);
  assert.deepEqual(JSON.parse(String(await readRegular(file))),data,'stale replay projection');
  console.log('Verified 3 historical runs, 30 probes and 2 dependency edges.');
}
