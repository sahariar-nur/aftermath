const $=id=>document.getElementById(id);
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const idle='idle', done='complete', failed='failed';
const busy=phase=>![idle,done,failed].includes(phase);
const unknown='Unknown';
const phases={
  planningRepair:['Repair plan','Choose a first move.','Checking the prior failure and the approved repair options.'],
  installing:['Preparing','Install the evaluator.','Loading the pinned Agent Learning Kit into the temporary project.'],
  testing:['Scoring checks','Check the evaluator.','Testing known matches and mismatches before using live data.'],
  building:['Sandbox','Build the API.','Building the Node.js service from the approved source.'],
  launching:['Sandbox','Start three services.','Waiting for Redis, the API and the proxy to start.'],
  measuring:['Baseline','Write a test value.','Checking the starting value through the proxy and directly in Redis.'],
  inplace:['First test','Change it in place.','Checking reads while Redis keeps running.'],
  restart:['Second test','Restart Redis.','Checking the same key after a restart and a memory limit change.'],
  removing:['Cleanup','Remove the stack.','Checking that no temporary project resources remain.'],
  approval:['Human approval','Review the plan.','The operator must approve this exact sandbox run in the terminal. No change has been applied.'],
  investigate:['Investigating','Follow the request.','Checking the proxy route, API dependency and Redis storage settings.'],
  plan:['Planning','Two ways to change.','Compare a restart with changing the memory limit while Redis runs.'],
  predict:['Prediction','Ask the model.','Will the original key survive a restart? The forecast is recorded before testing.'],
  sandbox:['Sandbox','Test both paths.','Starting the isolated system and checking real requests against the original Redis value.'],
  stopping:['Cleanup','Closing the sandbox.','Waiting for the operator to confirm shutdown.'],
  verify:['Verification','Check the evidence.','Comparing API reads, Redis values and process identities.'],
  recommend:['Verdict','Decide from the data.','Checking the requested limit and the original value on both paths.'],
  evaluate:['Future AGI','Check the claims.','Evaluating groundedness and checking the trace receipt.'],
  failed:['Run incomplete','No verified result.','Review the operator log before requesting another run. Reset clears the view only.']
};
for(let limit=17;limit<=32;limit++)$('mib').add(new Option(limit+' MiB',String(limit)));
$('mib').value='23';

let current, pending=false, connected=false, startedAt, lastView='', revealAt, draw, setup=false, dirty=true;
const clock=value=>typeof value==='number'?value:Date.parse(value);
const utc=value=>Number.isFinite(clock(value))?new Date(clock(value)).toISOString():unknown;
const limit=bytes=>Number.isFinite(bytes)?(bytes/1048576)+' MiB':unknown;
const quote=value=>['SAFE','UNSAFE','UNKNOWN'].includes(value)?value:unknown;
const enabled=value=>value===true?'on':value===false?'off':'unknown';
const hostedOff=s=>s.providers?.future===false||s.trace?.status==='OFF';
const providerName=name=>name==='groq'?'Groq':name==='nvidia'?'NVIDIA':unknown;
const forecast=s=>s.provider?providerName(s.provider)+' / '+s.model+' · '+quote(s.prediction):
  'Forecast UNKNOWN · '+(s.providers?.llm?'No valid reply':'Models off');
const traceLabel=s=>hostedOff(s)?'Hosted trace off':s.trace?.verified?'Trace verified':'Trace unverified';
const label=row=>row?.preserved===true?'value retained':row?.http===404&&row?.preserved===false?'key missing':'retention unknown';
const actual=s=>s?.phase===done&&s.decision?.verdict==='BLOCK'&&s.comparison?.proposed?.http===404&&s.comparison?.proposed?.preserved===false;
const verified=s=>actual(s)&&s.decision.alternative==='IN_PLACE'&&s.comparison?.alternative?.preserved===true;
function add(parent,text,cls='',tag='p'){
  const item=document.createElement(tag);
  item.textContent=text;
  if(cls)item.className=cls;
  $(parent).append(item);
}

function repairEvidence(s){
  const {memory,record,first,model,status}=s.recovery;
  $('evidence').replaceChildren();
  add('evidence',first?'Groq / '+model+' proposed '+first:'Local planning · '+status);
  add('evidence','Memory · episode '+memory.episode,'','h3');
  add('evidence','Tried '+(memory.executed.join(' → ')||'no moves')+'. Still down · '+memory.unresolved.join(', '));
  add('evidence','Prior run · '+memory.id);
  for(const [i,check] of record.checks.entries()){
    const plan=record.plans[i-1];
    add('evidence',plan?i+' · '+plan.move+' · '+plan.source:'Initial inspection','','h3');
    add('evidence',Object.entries(check.states).map(([service,value])=>service+' '+value).join(' · '));
    const direct=check.preserved===null?'unavailable':check.preserved?'matched':'different';
    add('evidence','Key HTTP '+(check.http??'unavailable')+' · Redis '+direct+' · ALK '+check.alk,check.score?'good':'');
  }
  const last=record.checks.at(-1);
  add('evidence','Final readback','','h3');
  add('evidence','Original SHA-256 · '+last.expectedHash);
  add('evidence','HTTP SHA-256 · '+(last.observedHash??'missing'));
  add('evidence','Redis SHA-256 · '+(last.directHash??'missing'));
  add('evidence','Run · '+s.id+' · '+s.commit);
  add('evidence','Reset and cleanup verified. Hosted trace off for recovery.');
  $('evidence').scrollTop=0;
}
function evidence(s){
  const c=s.comparison;
  $('evidence').replaceChildren();
  add('evidence',forecast(s));
  add('evidence',actual(s)?'Block restart · Health '+c.proposed.health+' · Original key HTTP '+c.proposed.http:'Restart impact unknown',actual(s)?'danger':'');
  add('evidence',verified(s)?'In place · '+limit(c.alternative.limitBytes)+' · '+s.decision.successfulSamples+' matching samples · original value retained':'In-place change unverified',verified(s)?'good':'');
  add('evidence','Hosted Future AGI','','h3');
  if(hostedOff(s))add('evidence','Off · No hosted trace or groundedness scores. ALK checks run locally.');
  else{
    add('evidence',traceLabel(s)+' · '+(s.trace?.traceId||unknown));
    if(s.trace?.verified&&s.trace.steps?.length)add('evidence',s.trace.steps.join(' → '));
    hostedScores(s.evaluations);
  }
  add('evidence','Probe details · Local ALK','','h3');
  for(const [path,name] of [['baseline','Before'],['proposed','Restart, then set'],['alternative','Set in place']]){
    const row=c?.[path];
    if(!row){add('evidence',name+' · Missing observation');continue}
    add('evidence',name+' · '+limit(row.limitBytes)+' · '+label(row),'','strong');
    add('evidence','Health '+(row.health??unknown)+' · Key HTTP '+(row.http??unknown)+' · ALK exact match '+(row.alk??unknown));
    if(row.samples?.length)add('evidence',row.samples.filter(r=>r.http===200&&r.match).length+' / '+row.samples.length+' matching sampled requests');
    add('evidence',utc(row.at));
    add('evidence','HTTP value SHA-256 · '+(row.observedHash||'No value'));
    add('evidence','Redis value SHA-256 · '+(row.directHash||'No value'));
  }
  add('evidence','The in-place setting is temporary. Sampled requests cannot establish continuous uptime.');
  add('evidence','Run record','','h3');
  add('evidence','Run · '+(s.id||unknown));
  add('evidence','Commit · '+(s.commit||unknown));
  add('evidence','Expected value SHA-256 · '+(c?.expectedHash||unknown));
  add('evidence',c?.reset?'Sandbox reset confirmed. No production change.':'Reset unconfirmed.');
  $('evidence').scrollTop=0;
}

function hostedScores(rows){
  const cases={block:'Restart lost the value',control:'Restart preserved the value (negative control)',alternative:'In-place change preserved the value'};
  if(!rows?.length)add('evidence','Groundedness scores unavailable.');
  else for(const row of rows){
    const scored=row.status==='COMPLETED'&&Number.isFinite(row.score);
    add('evidence',(cases[row.name]||row.name)+' · '+(scored?'Groundedness '+row.score+(row.agrees?'':' · disagrees with probes'):unknown),scored&&!row.agrees?'danger':'');
  }
}

let recoveryMode=false;
function present(s){
  const phase=s.phase, previous=current;
  current=s;
  const isIdle=phase===idle, complete=phase===done, active=busy(phase);
  if(previous?.id!==s.id||!previous||previous.phase===idle&&active)startedAt=Date.now();
  if(Number.isFinite(clock(s.startedAt)))startedAt=clock(s.startedAt);
  if(actual(s)&&(!actual(previous)||previous.id!==s.id))revealAt=performance.now();
  if(!actual(s))revealAt=null;
  document.body.dataset.phase=phase;
  document.body.classList.toggle('block',actual(s));
  $('connection').textContent=active?'Live run':isIdle?'Live sandbox':complete?'Run complete':'Incomplete';
  $('elapsed').hidden=!active;
  $('controls').hidden=active;
  const repair=isIdle?recoveryMode:!!s.faults;
  $('run').hidden=$('switch').hidden=!isIdle;
  $('target').hidden=!isIdle||repair;
  $('scenario').hidden=!isIdle||!repair;
  $('switch').textContent=repair?'Compare a change':'Try recovery';
  $('action').textContent=repair?'Run recovery':'Test change';
  $('open').hidden=!complete;
  $('reset').hidden=isIdle||active;
  $('identity').textContent=s.id&&!isIdle?'Run · '+s.id.slice(0,8):'SoloForge · Track 05';
  $('context').textContent=isIdle?'Isolated Compose · Human approval required':repair?'Faults · '+s.faults.split(',').join(' + '):'Redis · '+s.mib+' MiB target · Sandbox only';
  $('summary').replaceChildren();
  const noModel=s.providers?.llm===false;
  const keyless=noModel&&hostedOff(s);
  $('groq').textContent=s.provider?providerName(s.provider):s.providers?.order?.map(providerName).join(' → ')||'Models off';
  $('hosted').textContent='Hosted Future AGI '+(hostedOff(s)?'off':enabled(s.providers?.future));
  $('providers').hidden=false;
  let chapter=phases[phase];
  if(isIdle)chapter=['Proposed change','Will a restart\nlose the data?','Raise the Redis memory limit. Let AFTERMATH compare a restart with an in-place change before you decide.'];
  if(isIdle&&keyless)chapter=['Keyless mode','Will a restart\nlose the data?','Raise the Redis memory limit. AFTERMATH compares both changes with real sandbox requests and local scoring.'];
  if(phase==='predict'&&noModel)chapter=['Models off','Forecast unknown.','The sandbox will test both changes without a model prediction.'];
  if(phase==='evaluate'&&hostedOff(s))chapter=['Local scoring','Check the probes.','ALK scores exact matches locally. Hosted tracing and evaluations are off.'];
  if(repair){
    $('groq').textContent=s.providers?.order?.includes('groq')?'Groq enabled':'Local planning';
    $('hosted').textContent='Hosted trace off';
    if(isIdle)chapter=['Recovery agent','Can the request\nget through?','Choose services to interrupt. The agent checks the original value after each repair and replans if the route is still down.'];
    if(phase==='sandbox')chapter=['Sandbox','Prepare the test.','Opening the approved temporary project.'];
    if(phase==='measuring')chapter=['Recovery agent','Test each repair.','Checking the route and original value after each move.'];
  }
  if(complete&&repair){
    const {verdict,record}=s.recovery;
    const recovered=verdict==='RECOVERED';
    chapter=recovered?['Recovery verified','Route restored.\nValue intact.','The original value matched through HTTP and Redis after '+record.plans.length+' repair moves.']:
      ['Recovery unknown','Evidence incomplete.','The available checks did not verify recovery.'];
    add('summary',record.plans.map(p=>p.move).join(' → '));
    add('summary','ALK scores · '+record.checks.map(c=>c.alk).join(' → '),recovered?'good':'');
    repairEvidence(s);
  }else if(complete){
    chapter=['Decision unknown','Evidence incomplete.','The run does not establish a safe change.'];
    if(actual(s))chapter=['Block restart',!noModel&&s.prediction==='SAFE'?'The model said safe.\nThe sandbox said no.':'Redis is back.\nThe data is not.',
      'Health '+s.comparison.proposed.health+' · Original key HTTP '+s.comparison.proposed.http+' after restart.'];
    if(verified(s))add('summary','In place · '+s.mib+' MiB · '+s.decision.successfulSamples+' matching reads. Value retained.','good');
    add('summary',keyless?'Keyless mode · Forecast UNKNOWN':forecast(s)+'   /   '+traceLabel(s));
    evidence(s);
  }else{
    if($('proof').open)$('proof').close();
    if((active||phase===failed)&&s.prediction)add('summary',forecast(s));
  }
  [$('step').textContent,$('headline').textContent,$('detail').textContent]=chapter;
  dirty=true;
  if(!setup&&s.nodes?.length&&s.edges?.length)void initCity(s);
}

async function initCity({nodes,edges}){
  setup=true;
  async function fallback(){
    const sky=document.createElement('canvas');
    sky.id='sky';
    $('sky').replaceWith(sky);
    document.body.classList.add('flat');
    $('tags').replaceChildren();
    for(const n of nodes)add('tags',n.name,'','span');
    draw=(await import('./fallback.js')).city(sky,nodes,edges);
    dirty=true;
  }
  try{
    const sky=$('sky');
    if(!sky.getContext('webgl2',{alpha:true,powerPreference:'high-performance'}))throw Error();
    draw=(await import('./city.js')).city(sky,nodes,edges);
    sky.addEventListener('webglcontextlost',e=>{e.preventDefault();void fallback()},{once:true});
    dirty=true;
  }catch{await fallback()}
}
function frame(now){
  if(draw&&(!motion.matches||dirty)){
    const t=motion.matches?0:now/1000;
    const age=motion.matches?8:(now-revealAt)/1000;
    let front=-.4,recovery=0,reverse=false;
    if(revealAt!=null){
      front=Math.min(1.65,age*.88);
      if(verified(current)&&age>3){
        reverse=age<5;
        front=Math.max(-.4,1.65-(age-3)*1.025);
        recovery=Math.min(1,Math.max(0,age-5));
      }
    }
    draw(t,front,recovery,1,reverse);
    dirty=false;
  }
  requestAnimationFrame(frame);
}
motion.addEventListener('change',()=>{dirty=true});
addEventListener('resize',()=>{dirty=true});
requestAnimationFrame(frame);

function buttons(){
  for(const name of ['mib','run','reset','switch','faults'])$(name).disabled=pending||!connected;
}
function notice(message){
  $('notice').textContent=message;
  $('notice').hidden=!message;
}
let sequence=0;
async function refresh(){
  const request=++sequence;
  try{
    const res=await fetch('/state',{cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(!res.ok)throw Error();
    const state=await res.json();
    if(sequence!==request)return;
    if(![idle,done,...Object.keys(phases)].includes(state.phase))throw Error();
    const view=JSON.stringify([state.phase,state.id,state.mib,state.prediction,state.provider,state.model,state.trace?.verified,state.trace?.status,state.providers]);
    if(!connected||view!==lastView){
      notice('');
      present(state);
      lastView=view;
    }
    connected=true;
    if(busy(state.phase)){
      const sec=Math.floor(Math.max(0,Date.now()-startedAt)/1000);
      $('elapsed').textContent=[Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':');
    }
  }catch{
    if(sequence!==request)return;
    connected=false;
    document.body.dataset.phase='offline';
    $('connection').textContent='Offline';
    $('providers').hidden=true;
    $('elapsed').hidden=true;
    notice('Operator unreachable. The last view may be stale. Reconnecting…');
  }finally{buttons()}
}
async function post(path,body){
  if(pending||!connected)return;
  pending=true;
  buttons();
  notice('');
  try{
    const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error();
  }catch{
    notice('Request unconfirmed. Check the terminal before retrying.');
  }finally{
    await refresh();
    pending=false;
    buttons();
  }
}
$('controls').addEventListener('submit',e=>{
  e.preventDefault();
  if(current?.phase===idle)void post('/run',recoveryMode?{faults:$('faults').value}:{mib:Number($('mib').value)});
});
$('switch').onclick=()=>{
  if(current?.phase===idle){recoveryMode=!recoveryMode;present(current)}
};
$('reset').onclick=()=>void post('/reset',{});
$('open').onclick=()=>{$('proof').showModal();$('evidence').scrollTop=0};
$('close').onclick=()=>$('proof').close();
async function poll(){await refresh();setTimeout(poll,650)}
void poll();
