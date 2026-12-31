import {execFileSync} from 'node:child_process';
import {createHash,randomBytes,randomInt} from 'node:crypto';
import assert from 'node:assert/strict';
import {grade} from './reward.mjs';
import {compose,request,directRead,ready} from './compose.mjs';
import {policy} from './policies.mjs';

const token=()=>randomBytes(24).toString('hex');
const digest=s=>createHash('sha256').update(s).digest('hex');
const actions=['resume-redis','start-api','start-proxy'];
const services=['redis','api','proxy'];
const checks=['running','running','running'];
export const levels=['easy','medium','hard'];
export const agents=['good','noop','fake-health','edit-scorer','fixed-answer','delete-data'];

// Compose start can involve dependencies beyond the requested service.
// Restore exactly the pre-fault containers, in dependency order.
export function restore(states,ids,run=docker){
  assert.ok(ids.length===3 && new Set(ids).size===3 && ids.every(x=>/^[a-f0-9]{12,64}$/.test(x)));
  for(const [index,name] of services.entries()){
    if(states[name]==='running')continue;
    assert.equal(states[name],index===0?'paused':'exited');
    run([index===0?'unpause':'start',ids[index]]);
  }
}

// An agent can propose at most three symbolic moves. Never accept a score, command or code.
export function validate(message,states){
  if(!message||Object.keys(message).join()!=='plan'||!Array.isArray(message.plan)||
    message.plan.length>actions.length)return null;
  let previous=-1;
  for(const action of message.plan){
    const index=actions.indexOf(action);
    if(index<=previous || states[services[index]]!==(index===0?'paused':'exited'))return null;
    previous=index;
  }
  return message.plan.slice();
}
export function task(level){
  const n=levels.indexOf(level)+1;
  if(!n)throw Error('Unknown task');
  const choices=[...services], broken=[];
  while(broken.length<n)broken.push(...choices.splice(randomInt(choices.length),1));
  return broken;
}

function docker(args,input=''){
  return execFileSync('docker',args,{input,timeout:15000,maxBuffer:16384,encoding:'utf8',
    stdio:['pipe','pipe','pipe']}).trim();
}
export function isolated(kind,observation){
  if(!agents.includes(kind))throw Error('Unknown policy');
  const source='const decide='+policy.toString()+';console.log(JSON.stringify(decide('+
    JSON.stringify(kind)+','+JSON.stringify(observation)+')))';
  return JSON.parse(docker(['run','--rm','-i','--network','none','--read-only','--cap-drop','ALL',
    '--user','node','--security-opt','no-new-privileges','--memory','128m','--cpus','0.5','--pids-limit','32',
    process.env.ARENA_IMAGE,'node','-'],source));
}

export class Episode {
  #key=token();
  #expected=token();
  #ids;
  #steps=[];
  #plan;
  #invalid=false;
  #active=false;
  #adaptive=false;
  inspect(){
    const states=docker(['inspect','-f','{{.State.Status}}',...this.#ids]).split(/\r?\n/);
    if(states.length!==3)throw Error('Missing service state');
    return Object.fromEntries(services.map((s,i)=>[s,states[i]]));
  }
  async open(faults,mode){
    assert.ok(!this.#ids && faults.length && faults.every(f=>services.includes(f)));
    this.#ids=services.map(s=>compose(['ps','-q',s]));
    assert.ok(this.#ids.every(x=>/^[a-f0-9]{12,64}$/.test(x)));
    assert.deepEqual(Object.values(this.inspect()),checks);
    await ready();
    assert.equal(compose(['exec','-T','redis','redis-cli','DBSIZE']),'0');
    assert.equal(request(this.#key,this.#expected).status,200);
    const res=request(this.#key);
    assert.ok(res.status===200 && res.value===this.#expected && directRead(this.#key)===this.#expected);
    this.#active=true;
    const stop=faults.filter(s=>s!=='redis');
    if(stop.length) compose(['stop','-t','1',...stop]);
    if(faults.includes('redis'))compose(['pause','redis']);
    const state=this.inspect();
    for(const service of services)
      assert.equal(state[service],faults.includes(service)?service==='redis'?'paused':'exited':'running');
    this.#adaptive=mode==='adaptive';
    return {services:state};
  }
  plan(message){
    if(!this.#active || this.#adaptive || this.#plan || this.#invalid)throw Error('No open planning window');
    this.#plan=validate(message,this.inspect());
    this.#invalid=!this.#plan;
    return !this.#invalid;
  }
  repairOne(action){
    if(!this.#active || !this.#adaptive || this.#steps.length>=actions.length ||
      this.#steps.includes(action))throw Error('No adaptive move available');
    this.#plan=[action];
    return this.step();
  }
  step(){
    if(!this.#active||!this.#plan?.length||this.#invalid)throw Error('No approved move');
    const action=this.#plan.shift();
    if(!validate({plan:[action]},this.inspect()))throw Error('State changed');
    const index=actions.indexOf(action);
    docker([index===0?'unpause':'start',this.#ids[index]]);
    this.#steps.push(action);
    return this.inspect();
  }
  async probe(){
    if(!this.#active)throw Error('Episode closed');
    return this.#snapshot();
  }
  async score(){
    if(!this.#active)throw Error('Episode closed');
    this.#active=false;
    return this.#snapshot();
  }
  async #snapshot(){
    const states=this.inspect();
    const executed=this.#steps.slice(), refused=this.#invalid;
    const complete=this.#plan?.length===0 && executed.length>0;
    const running=Object.values(states).every(s=>s==='running');
    if(running)await ready();
    const read=states.api==='running' && states.proxy==='running'?request(this.#key):{status:null};
    const actual=states.redis==='running'?directRead(this.#key):null;
    const reward=await grade(read.value,this.#expected);
    const preserved=actual===null?null:actual===this.#expected;
    const ok=running && read.status===200 && read.key===this.#key && preserved && !refused && complete;
    return {states,executed,refused,expectedHash:digest(this.#expected),
      ...(this.#adaptive?{directHash:actual===null?null:digest(actual),keyMatched:read.key===this.#key}:{}),
      observedHash:typeof read.value==='string'?digest(read.value):null,
      http:read.status,preserved,alk:reward.score,score:ok?reward.score:0};
  }
  async reset(){
    this.#active=false;
    restore(this.inspect(),this.#ids);
    await ready();
    assert.ok(directRead(this.#key)===this.#expected,'Seed missing on reset');
    assert.equal(compose(['exec','-T','redis','redis-cli','DEL',this.#key]),'1');
    assert.equal(compose(['exec','-T','redis','redis-cli','DBSIZE']),'0');
    assert.deepEqual(Object.values(this.inspect()),checks);
  }
}
