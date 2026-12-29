import {checkedReplay,checkedInvestigation,evidence} from './evidence.js';
import {durations,duration,atStep,pauses,narrative,scene,illustration} from './story.js';
import {effects} from './sound.js';

const $=selector=>document.querySelector(selector);
const button=$('#execute'),label=$('#phase'),open=$('#open');
const replay=$('#replay'),skip=$('#skip'),track=$('#track');
const chapters=[...document.querySelectorAll('.chapters span')];
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const sweep=effects($('#audio'));
const holdMs=850, end=6750;

async function boot(){
  const data=await checkedReplay(await (await fetch('/replay.json')).json());
  const record=await checkedInvestigation(await (await fetch('/investigation.json')).json());
  const show=evidence(data,record);
  const run=data.runs[0];
  const script=narrative(run,record);
  const query=new URLSearchParams(location.search);
  const render=query.get('render')==='1' && query.get('present')==='1';
  const presenter=$('#present'),next=$('#next'),detail=$('#detail');
  let guided=false,step=0,since=0,playing=false,display=-2;
  function nameServices(i){
    const nginx=[0,1,2,8,9].includes(i);
    const names=nginx?['Nginx',record.phases[2].startup[2],record.phases[2].startup[0]]:data.nodes.map(n=>n.name);
    $('#case').textContent=nginx?'Sandbox A  /  Nginx':'Sandbox B  /  Traefik · 01';
    document.querySelectorAll('#tags span').forEach((tag,j)=>tag.textContent=names[j]);
  }
  let canvas=$('#sky'),draw;
  async function flat(){
    const fresh=canvas.cloneNode(false);
    canvas.replaceWith(fresh);canvas=fresh;
    document.body.classList.add('flat');
    $('#mode').textContent='2D  /  ';
    $('#tags').replaceChildren(...data.nodes.map(({name},i)=>{
      const el=document.createElement('span');
      el.textContent=name;
      el.style.left=[24,50,76][i]+'%';
      el.style.top=[25,17,22][i]+'%';
      return el;
    }));
    draw=(await import('./fallback.js')).city(canvas,data.nodes,data.edges);
    nameServices(display);
    dirty=true;
  }
  let dirty=true;
  try {
    if(!canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'high-performance'}))
      throw Error('No WebGL 2');
    draw=(await import('./city.js')).city(canvas,data.nodes,data.edges);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();void flat()},{once:true});
  } catch {await flat()}
  let start=-1,down=-1,chapter=-1,finished=false,skipped=false;
  let chargeSource=null, hiddenAt;
  const born=performance.now();
  const cancel=()=>{down=-1;chargeSource=null;button.style.removeProperty('--charge')};
  function begin(key){
    if(button.disabled||down>=0||finished)return;
    skipped=true;chargeSource=key;down=performance.now();
  }
  button.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    button.setPointerCapture(e.pointerId);begin(e.pointerId);
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
    if(chargeSource===e.pointerId)cancel();
  };
  button.onkeydown=e=>{
    if(['Space','Enter'].includes(e.code)){
      e.preventDefault();if(!e.repeat)begin(e.code);
    }
  };
  button.onkeyup=e=>{if(chargeSource===e.code)cancel()};
  button.onblur=cancel;
  addEventListener('blur',cancel);
  addEventListener('resize',()=>{dirty=true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancel();hiddenAt=performance.now();if(guided)coveredAt??=hiddenAt}
    else if(hiddenAt && start>=0)start+=performance.now()-hiddenAt;
  });
  // Scroll during playback to inspect the recorded sequence at a different pace.
  window.addEventListener('wheel',e=>{
    if(guided||start<0||finished||motion.matches||e.ctrlKey||$('#proof').open)return;
    const now=performance.now();
    const delta=Math.sign(e.deltaY)*Math.min(480,Math.abs(e.deltaY)*(e.deltaMode?55:3));
    start=now-Math.max(0,Math.min(end,now-start+delta));
  },{passive:true});
  motion.onchange=()=>{dirty=true;skipped=true};
  skip.onclick=()=>{skipped=true;button.focus()};
  open.onclick=()=>show();open.disabled=false;
  replay.onclick=()=>{
    cancel();start=-1;finished=false;dirty=true;
    button.hidden=button.disabled=replay.disabled=false;
    track.hidden=replay.hidden=true;
    button.focus();
  };
  $('#proof').onclose=()=>{if(finished)replay.focus()};
  button.disabled=false;
  function describe(i){
    if(display===i)return;
    display=i;
    nameServices(i);
    const part=i<0?['Dependency replay  /  01','See it break\nbefore it breaks.','Hold Execute to test a Redis shutdown against recorded requests.']:script[i];
    $('#eyebrow').textContent=part[0];
    $('h1').textContent=part[1];
    label.textContent=part[2];
    illustration(detail,part,run,record);
    document.body.dataset.scene=i;
    document.body.style.setProperty('--hue',i>=8?'#88f8cb':i===2||[4,5,7].includes(i)?'#ffb357':'#b8dcff');
  }
  function timeLeft(fraction){
    detail.querySelector('strong').textContent=(Math.round(run.outageMs*(1-fraction))/1000).toFixed(3)+' s';
  }
  function select(i,t,running=true){
    step=i;since=t;dirty=true;
    playing=running && !pauses.includes(i);
    document.body.dataset.step=i;
    next.textContent=!playing && !i?'Start presentation':i===9?'See evidence':pauses.includes(i)?'Continue  →':'Next  →';
    $('#back').disabled=i===0;
  }
  function mode(on){
    guided=on;cancel();finished=false;start=-1;chapter=-1;display=-2;dirty=true;coveredAt=undefined;
    presenter.textContent=on?'Free play':'Presenter';
    $('.actions').hidden=on;$('#guide').hidden=!on;
    button.hidden=button.disabled=open.disabled=false;
    replay.hidden=true;skip.hidden=on;track.hidden=!on;
    track.max=on?duration:end;
    if(on)select(0,performance.now(),false);
    else delete document.body.dataset.step;
  }
  function forward(){
    if(!step&&!playing)select(0,performance.now());
    else if(step===9)show(true);
    else select(step+1,performance.now());
  }
  presenter.onclick=()=>{skipped=true;mode(!guided);(guided?next:button).focus()};
  presenter.disabled=false;
  next.onclick=forward;
  $('#back').onclick=()=>select(Math.max(0,step-1),performance.now(),false);
  $('#reset').onclick=()=>{select(0,performance.now(),false);next.focus()};
  window.addEventListener('keydown',e=>{
    if(!guided||e.altKey||e.ctrlKey||e.metaKey)return;
    if($('#proof').open){
      if(e.code!=='KeyR')return;
      $('#proof').close();
      coveredAt=undefined;
    }
    if(!['ArrowLeft','ArrowRight','Space','KeyR'].includes(e.code))return;
    e.preventDefault();
    if(e.repeat)return;
    if(e.code==='KeyR')$('#reset').click();
    else if(e.code==='ArrowLeft')$('#back').click();
    else forward();
  });
  let coveredAt;
  function guide(t,exact=false){
    if(exact){
      const i=durations.findIndex((_,i)=>t<atStep(i+1));
      if(i!==step)select(i,atStep(i));
      since=atStep(step);
    }else if($('#proof').open||document.hidden){
      coveredAt??=t;return;
    }else{
      if(coveredAt!==undefined){since+=t-coveredAt;coveredAt=undefined}
      if(playing && t-since>=durations[step]){
        if(step===9){playing=false;show(true);return}
        select(step+1,t);
      }
    }
    const u=Math.min(1,Math.max(0,(t-since)/durations[step]));
    describe(step);
    const [front,recovery,reverse]=scene(step,motion.matches?1:u);
    if(reverse)timeLeft(motion.matches?1:u);
    if(step===1)Array.from(detail.children).forEach((line,i)=>line.classList.toggle('lit',motion.matches||u*7>=i));
    if(!motion.matches||dirty||exact){
      const clock=step===6?45-6*u:step>=7?t/1000-12:t/1000;
      draw(motion.matches?0:clock,front,recovery,1,reverse);
      window.framesRendered++;dirty=false;
    }
    const index=step<3?0:step<6?1:step===6?2:3;
    if(index!==chapter){
      chapter=index;
      chapters.forEach((el,i)=>el.classList.toggle('active',i===index));
    }
    track.value=atStep(step)+(playing||exact?u*durations[step]:0);
  }
  mode(query.get('present')==='1');
  window.framesRendered=0;
  function frame(t){
    if(guided){guide(t);requestAnimationFrame(frame);return}
    const reduced=motion.matches;
    const charge=down<0?0:Math.max(0,(t-down)/holdMs);
    if(down>=0)button.style.setProperty('--charge',Math.min(1,charge));
    if(charge>=1){
      cancel();start=t;dirty=true;button.disabled=true;open.disabled=true;
      if(!reduced)sweep(1400,70,2.8);
    }
    const elapsed=start<0?-1:(reduced||finished)?end:Math.max(0,Math.min(end,t-start));
    const p=elapsed/1000;
    const front=p<0?-.4:Math.max(-.4,Math.min(1.65,p*.72,(5.3-p)*.94));
    const intro=skipped||reduced?1:1-(1-Math.max(0,Math.min(1,(t-born)/1800)))**3;
    if(skip.hidden!==(intro===1))skip.hidden=intro===1;
    const clock=p<2.3?(t-born)/1000:((start-born)/1000+2.3-Math.min(1,Math.max(0,(p-3.55)/1.75))*2.3+Math.max(0,p-5.3));
    if(!reduced||dirty){
      draw(reduced?0:clock,front,Math.min(1,Math.max(0,p-5.3)),intro,p>=3.55&&p<5.3);
      window.framesRendered++;dirty=false;
    }
    const next=p<0?0:p<3.55?1:p<5.3?2:3;
    if(next!==chapter){
      chapter=next;
      if(next===2)sweep(160,1900,1.75);
      if(next===3)sweep(740,2200,.75);
      chapters.forEach((el,i)=>el.classList.toggle('active',i===next));
      $('#action').textContent=['Execute','Investigating…','Rewinding…','Checking…'][next];
      $('.hint').hidden=$('.symbol').hidden=next!==0;
    }
    describe(p<0?-1:p<1.3?3:p<3.55?4:p<5.3?6:7);
    if(next===2)timeLeft((p-3.55)/1.75);
    if(p>=0&&!finished){track.hidden=reduced;track.value=elapsed}
    if(!finished&&elapsed>=end){
      finished=true;button.hidden=true;open.disabled=false;replay.hidden=false;
      show(true);
    }
    requestAnimationFrame(frame);
  }
  if(render){
    await document.fonts.ready;
    document.body.classList.add('film');
    window.renderFrame=ms=>{
      if(!Number.isFinite(ms)||ms<0||ms>=duration)throw Error('Frame outside the presentation');
      guide(ms,true);
    };
    window.renderFrame(0);
  }else requestAnimationFrame(frame);
}
boot().catch(()=>{label.textContent='Unable to verify or render this replay.'});
