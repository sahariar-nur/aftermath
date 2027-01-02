'use strict';
const $ = id => document.getElementById(id);
const [restart, capacity, compound] = archive.snapshots;
const comparison = restart.comparison;
const cases = [
  [['Baseline', comparison.baseline], ['In place', comparison.alternative], ['Restart', comparison.proposed]],
  [['Constrained', capacity.record.constrained], ['Restored', capacity.record.restored]],
  compound.record.checks.map((check, i) => [['Outage','Proxy','Redis','API'][i], check])
];
const paths = [
  'M3 4h18v13H3z M8 21h8 M12 17v4',
  'M3 8h17l-4-4m4 4-4 4 M21 16H4l4-4m-4 4 4 4',
  'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
  'M3 6a9 3.5 0 1 0 18 0a9 3.5 0 1 0-18 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0'
];
let incident=0, step=2, node=0, timer;
function pressed(id, index) {
  [...$(id).children].forEach((el,i)=>el.setAttribute('aria-pressed', i===index));
}
function show() {
  const [name, sample] = cases[incident][step];
  const write = incident===1;
  const recovery = incident===2;
  const check = write ? sample.attempt : sample;
  const status = write ? sample.post : check.http;
  const success = check.alk===1 && check.preserved===true && status===200;
  const direct = check.preserved===null ? 'Unobserved' : check.preserved ? 'Match' : 'Missing';
  const title = recovery ? ['Route offline','Proxy started','Data intact','Route restored'][step]
    : write ? ['Write rejected','Write verified'][step] : ['Original intact','Value preserved','Customer key lost'][step];
  const reason = recovery ? [
    'Redis paused. Both the proxy and API exited.',
    'The local planner recalled a missed proxy. The API is still down.',
    'Redis has the value. The customer still cannot reach it.',
    'The request now returns the same value as the direct Redis read.'
  ][step] : write ? [
    'An existing key reads 200. Redis rejected the new write under memory pressure.',
    'Capacity restored. The retry succeeded and both values were verified.'
  ][step] : [
    'The original value is present at the initial 16 MiB limit.',
    'The temporary 29 MiB change preserved the value across three sampled reads.',
    'Restart reached 29 MiB. The health check passed, but the original key disappeared.'
  ][step];
  const states = sample.states;
  const http = status ?? 'offline';
  const facts = [
    (write?'POST ':'GET ')+http+' · Select a component to inspect its observation.',
    states ? 'Proxy is '+states.proxy+'.' : 'Request path through the proxy returned '+status+'.',
    states ? 'API is '+states.api+'.' : 'Health returned '+sample.health+'. '+(write?'Existing key GET '+sample.existing.http+'.':'Key GET '+check.http+'.'),
    'Direct Redis check · '+direct+'. '+(states?'Service '+states.redis+'.':write?'OOM count '+sample.oom+'.':'Limit '+sample.limitBytes/1048576+' MiB.')
  ];
  pressed('cases',incident);
  pressed('steps',step);
  pressed('nodes',node);
  [...$('nodes').children].forEach((el,i)=>el.classList.toggle('bad', [
    false,states?.proxy==='exited',states?.api==='exited',(!check.preserved || (write && status!==200))][i]));
  $('detail').textContent=facts[node];
  const pills = [
    [recovery ? 'Step ' + step + '/3' : 'Health ' + sample.health, recovery ? 'step' : 'ok'],
    [(write?'POST ':'GET ')+http, success ? 'ok' : 'fail']
  ];
  $('verdict').innerHTML = '<div class="signals">'+pills.map(([text,state]) =>
    '<span class="'+state+'">'+text+'</span>').join('')+'</div><h3>'+title+'</h3><p>'+reason+
    '</p><strong>ALK '+check.alk+' / 1 &nbsp; · &nbsp; '+name+'</strong>';
  $('nodes').classList.toggle('recovered',success);
  $('checks').innerHTML=[['Customer request',(write?'POST ':'GET ')+http],['Direct Redis read',direct],['ALK equality',check.alk?'Value verified':'No verified match']].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('');
  $('source').textContent=[
    'Separate change paths from one comparison. The in-place samples cover a short window only. Historical Groq prediction: UNSAFE. TraceAI trace '+restart.trace.traceId+'. Hosted scores for block, control and alternative: 1, 0, 1.',
    'The direct check and ALK score refer to the attempted new key. The existing key remained readable. The OOM counter is cumulative.',
    'Historical Groq response was invalid. The local fallback restored services. Redis alone cannot establish end-to-end recovery.'
  ][incident]+' Run '+archive.snapshots[incident].id;
  $('raw').textContent=JSON.stringify(archive.snapshots[incident],null,2);
}
function pause() {
  clearInterval(timer);
  timer=null;
  $('play').classList.remove('running');
  $('play').textContent='Replay';
}
function choose(i) {
  pause();
  incident=i; step=i===0?2:0; node=0;
  $('steps').replaceChildren(...cases[i].map(([label],j)=>{
    const b=document.createElement('button');
    b.textContent=label;
    b.onclick=()=>{pause();step=j;show()};
    return b;
  }));
  show();
}
['Customer','Proxy','API','Redis'].forEach((label,i)=>{
  const b=document.createElement('button');
  b.innerHTML='<span class="tile"><i></i><i></i><i></i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[i]+'"/></svg></span>'+label;
  b.onclick=()=>{node=i;show()};
  $('nodes').append(b);
});
[...$('cases').children].forEach((b,i)=>b.onclick=()=>choose(i));
$('play').onclick=()=>{
  if(timer) return pause();
  step=0;node=0;show();
  $('play').classList.add('running');
  $('play').textContent='Stop';
  timer=setInterval(()=>{
    step++;show();
    if(step===cases[incident].length-1) pause();
  },2600);
};
$('solid').onclick=()=> $('solid').setAttribute('aria-pressed',document.body.classList.toggle('solid'));
for(const task of new Set(archive.trials.map(t=>t.task))) $('task').add(new Option(task,task));
$('task').value='proxy-capacity-missing';
function compare() {
  $('rows').replaceChildren();
  for(const [policy,label] of Object.entries({good:'Reference',local:'Local ML','local-memory':'ML + memory',baseline:'Service rules'})){
    const all=archive.trials.filter(t=>t.policy===policy);
    const run=all.find(t=>t.task===$('task').value && t.trial===Number($('trial').value));
    const row=document.createElement('div');
    const moves=run.steps.map(([a,r])=>a+(r==='applied'?'':' ('+r+')')).join(' → ');
    row.innerHTML='<b>'+label+' · '+all.filter(t=>t.outcome==='RECOVERED').length+'/'+all.length+'</b><span>'+moves+'</span><b class="'+(run.outcome==='RECOVERED'?'ok':'fail')+'">'+run.outcome.toLowerCase()+'</b>';
    $('rows').append(row);
  }
}
$('task').onchange=$('trial').onchange=compare;
compare();
choose(0);

// Build a small normal map on resize. Neutral RG keeps the interior still.
const header = document.querySelector('header');
function optics() {
  const w = header.offsetWidth, h = header.offsetHeight, radius = h/2;
  const canvas = document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d');
  if(!ctx) return;
  const pixels=ctx.createImageData(w,h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const dx=x-Math.max(radius,Math.min(w-radius,x)), dy=y-radius;
    const d=Math.hypot(dx,dy);
    const bend=-120*Math.max(0,1-Math.abs(radius-d)/10)**2/Math.max(1,d);
    const i=(y*w+x)*4;
    pixels.data[i]=128+dx*bend;
    pixels.data[i+1]=128+dy*bend;
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  $('rim').setAttribute('href',canvas.toDataURL());
}
if(window.ResizeObserver && CSS.supports('backdrop-filter','url("#lens")')){
  new ResizeObserver(optics).observe(header);
}
header.onpointermove=e=>{
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)
    header.style.setProperty('--glint', (e.clientX-header.getBoundingClientRect().left)+'px');
};

const links=document.querySelectorAll('nav a');
function highlight(){
  let current='#top';
  for(const section of document.querySelectorAll('main section')){
    if(section.getBoundingClientRect().top<=innerHeight*0.45) current='#'+section.id;
  }
  if(scrollY + innerHeight >= document.documentElement.scrollHeight-2) current='#run';
  links.forEach(link=>link.setAttribute('aria-current',link.hash===current?'location':'false'));
}
addEventListener('scroll',highlight,{passive:true});
highlight();
