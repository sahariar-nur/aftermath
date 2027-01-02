'use strict';
const $ = id => document.getElementById(id);
if(typeof archive==='undefined'){
  $('error').hidden=false;
  document.querySelector('.console').replaceChildren($('error'));
} else {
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
  const group=$(id);
  if(id!=='nodes')slide(group,group.children[index]);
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
    (write?'POST ':'GET ')+http+' · Select a service to inspect its observation.',
    states ? 'Proxy is '+states.proxy+'.' : 'Proxied request returned '+status+'.',
    states ? 'API is '+states.api+'.' : 'Health returned '+sample.health+'. '+(write?'Existing key GET '+sample.existing.http+'.':'Key GET '+check.http+'.'),
    'Direct Redis check · '+direct+'. '+(states?'Service '+states.redis+'.':write?'OOM count '+sample.oom+'.':'Limit '+sample.limitBytes/1048576+' MiB.')
  ];
  pressed('cases',incident);
  pressed('steps',step);
  pressed('nodes',node);
  [...$('nodes').children].forEach((el,i)=>el.classList.toggle('bad', [
    !success,states?.proxy==='exited',states?.api==='exited',(!check.preserved || (write && status!==200))][i]));
  $('detail').textContent=facts[node];
  const values=[(write?'POST ':'GET ')+http,states?.proxy||'HTTP '+status,states?.api||'Health '+sample.health,direct];
  [...$('nodes').children].forEach((b,i)=>{
    b.querySelector('sub').textContent=values[i];
    b.classList.toggle('verified',i===3 && check.preserved===true);
  });

  const pills = [
    [recovery ? 'Step ' + step + '/3' : 'Health ' + sample.health, recovery ? 'step' : 'ok'],
    [(write?'POST ':'GET ')+http, success ? 'ok' : 'fail']
  ];
  $('verdict').innerHTML = '<div class="signals">'+pills.map(([text,state]) =>
    '<span class="'+state+'">'+text.split(' ')[0]+' <b>'+text.split(' ')[1]+'</b></span>').join('')+'</div><h3>'+title+'</h3><p>'+reason+
    '</p><strong>ALK '+check.alk+' / 1 &nbsp; · &nbsp; '+name+'</strong>';
  $('nodes').classList.toggle('recovered',success);
  $('checks').innerHTML=[['Customer request',(write?'POST ':'GET ')+http],['Direct Redis read',direct],['ALK equality',check.alk?'Value verified':'No verified match']].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('');
  $('finding').textContent=[
    'Decision: '+restart.decision.verdict+' the restart. The in-place alternative preserved the key in '+restart.decision.successfulSamples+' sampled reads. The two changes were tested separately.',
    'Existing read: HTTP '+sample.existing?.http+'. New key after POST: HTTP '+check.http+'. Restoring capacity makes the retry possible.',
    'Local fallback · '+(sample.executed?.join(' → ')||'No repairs yet')+'. The customer needs the whole route.'
  ][incident];
  [...$('events').children].forEach((button,i)=>button.setAttribute('aria-pressed',i===step));
  $('proof').querySelector('h2').textContent=['Did the value survive?','Can the customer write?','Is the route back?'][incident];
  $('verdict').classList.toggle('success',success);
  $('origin').textContent=['Change comparison','Write capacity','Compound recovery'][incident]+'  /  '+name;
  $('trace').hidden=incident!==0;
  $('source').textContent=[
    'Separate change paths from one comparison. The in-place samples cover a short window only. Groq predicted UNSAFE. Historical TraceAI ID '+restart.trace.traceId+'. ',
    'The direct check and ALK score refer to the attempted new key. The existing key remained readable. The OOM counter is cumulative.',
    'Historical Groq response was invalid. The local fallback restored services. Redis alone cannot establish end-to-end recovery.'
  ][incident];

}
function pause() {
  clearInterval(timer);
  timer=null;
  $('play').classList.remove('running');
  $('play').textContent='Replay';
  $('play').title='Play recorded steps';
}
function choose(i) {
  pause();
  incident=i; step=i===0?2:0; node=0;
  $('raw').textContent=JSON.stringify(archive.snapshots[incident],null,2);
  $('raw').scrollTop=0;
  $('trace').open=false;
  $('steps').replaceChildren(...cases[i].map(([label],j)=>{
    const b=document.createElement('button');
    b.textContent=label;
    b.onclick=()=>{pause();step=j;show()};
    return b;
  }));
  $('events').replaceChildren(...cases[i].map(([label,s],j)=>{
    const button=document.createElement('button');
    const action=document.createElement('strong');
    action.textContent=s.executed?.at(-1)||label;
    const result=document.createElement('span');
    result.textContent=(i===1?'POST '+s.post:'GET '+(s.http??'offline'))+' · ALK '+(s.attempt||s).alk;
    result.className=(s.attempt||s).alk===1?'ok':'fail';
    button.append(action,result);
    button.onclick=()=>{pause();step=j;show()};
    return button;
  }));
  show();
}
['Customer','Proxy','API','Redis'].forEach((label,i)=>{
  const b=document.createElement('button');
  b.innerHTML='<span class="tile"><i></i><i></i><i></i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[i]+'"/></svg></span>'+label+'<sub></sub>';
  b.onclick=()=>{node=i;show()};
  $('nodes').append(b);
});
[...$('cases').children].forEach((b,i)=>b.onclick=()=>choose(i));
$('play').onclick=()=>{
  if(timer) return pause();
  step=0;node=0;show();
  $('play').classList.add('running');
  $('play').textContent='Stop';
  $('play').title='Stop replay';
  timer=setInterval(()=>{
    step++;show();
    if(step===cases[incident].length-1) pause();
  },2600);
};
$('solid').onclick=()=> $('solid').setAttribute('aria-pressed',document.body.classList.toggle('solid'));
for(const task of new Set(archive.trials.map(t=>t.task))) $('task').add(new Option(task,task));
$('task').value='proxy-capacity-missing';
function compare() {
  $('lesson').textContent=$('task').value==='proxy-capacity-missing'
    ? 'Here the order matters. A restore before capacity is available spends a move without writing the value.'
    : '';
  $('rows').replaceChildren();
  for(const [policy,label] of Object.entries({good:'Reference',local:'Local ML','local-memory':'ML + memory',baseline:'Service rules','local-prereq-v1':'ML + filter v1','local-prereq-v1-memory':'ML + filter v1 + memory'})){
    const all=archive.trials.filter(t=>t.policy===policy);
    const run=all.find(t=>t.task===$('task').value && t.trial===Number($('trial').value));
    if(!run)continue;
    const row=document.createElement('div');
    const moves=run.steps.map(([a,r])=>a+(r==='applied'?'':' ('+r+')')).join(' → ');
    const wins=all.filter(t=>t.outcome==='RECOVERED').length;
    const meter=document.createElement('div');
    meter.className='meter';
    meter.textContent=label+' · '+wins+'/'+all.length;
    meter.style.setProperty('--wins',100*wins/all.length+'%');
    const actions=document.createElement('span');
    actions.textContent=moves||'No action';
    const outcome=document.createElement('b');
    outcome.className=run.outcome==='RECOVERED'?'ok':'fail';
    outcome.textContent=run.outcome.toLowerCase();
    row.append(meter,actions,outcome);
    $('rows').append(row);
  }
}
$('task').onchange=$('trial').onchange=compare;
for(const phase of restart.trace.steps){
  const item=document.createElement('li');
  item.textContent=phase;
  $('spans').append(item);
}
$('scores').textContent=restart.evaluations.map((entry,i)=>['Block','Control','Alternative'][i]+'  '+entry.score).join('    /    ');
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
function slide(group,active){
  if(!active)return;
  group.style.setProperty('--offset',active.offsetLeft+'px');
  group.style.setProperty('--width',active.offsetWidth+'px');
}
function highlight(){
  let current='#top';
  for(const section of document.querySelectorAll('main section')){
    if(section.getBoundingClientRect().top<=innerHeight*0.45) current='#'+section.id;
  }
  if(scrollY + innerHeight >= document.documentElement.scrollHeight-2) current='#run';
  links.forEach(link=>link.setAttribute('aria-current',link.hash===current?'location':'false'));
  slide(document.querySelector('nav'),[...links].find(link=>link.hash===current));
}
addEventListener('scroll',highlight,{passive:true});
addEventListener('resize',()=>{
  slide($('cases'),$('cases').children[incident]);
  slide($('steps'),$('steps').children[step]);
  highlight();
});
for(const group of [$('cases'),$('steps'),$('nodes'),$('events')]){
  group.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    const n=group.children.length;
    const index=[...group.children].indexOf(e.target);
    const next=e.key==='Home'?0:e.key==='End'?n-1:(index+(e.key==='ArrowLeft'?-1:1)+n)%n;
    group.children[next].focus();
    group.children[next].click();
  };
}
const deck=document.querySelector('.console');
deck.onpointermove=e=>{
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const rect=deck.getBoundingClientRect();
  deck.style.setProperty('--light',Math.round(100*(e.clientX-rect.left)/rect.width)+'%');
};
highlight();

}
