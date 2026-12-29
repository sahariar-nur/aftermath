import {checkedReplay,evidence} from './evidence.js';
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
  const show=evidence(data);
  const run=data.runs[0];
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
    if(document.hidden){cancel();hiddenAt=performance.now()}
    else if(hiddenAt && start>=0)start+=performance.now()-hiddenAt;
  });
  // Scroll during playback to inspect the recorded sequence at a different pace.
  window.addEventListener('wheel',e=>{
    if(start<0||finished||motion.matches||e.ctrlKey||$('#proof').open)return;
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
  window.framesRendered=0;
  function frame(t){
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
      draw(reduced?0:clock,front,Math.min(1,Math.max(0,p-5.3)),intro);
      window.framesRendered++;dirty=false;
    }
    const next=p<0?0:p<3.55?1:p<5.3?2:3;
    if(next!==chapter){
      chapter=next;
      if(next===2)sweep(160,1900,1.75);
      if(next===3)sweep(740,2200,.75);
      chapters.forEach((el,i)=>el.classList.toggle('active',i===next));
      document.body.style.setProperty('--hue',['#b8dcff','#ffb357','#dcecff','#88f8cb'][next]);
    }
    const text=p<0?'Stop Redis and watch the impact travel through a recorded system.':p<2.3?'Redis stops. The API waits, even as its health check keeps passing.':p<3.55?'The read timed out after '+run.outageMs+' ms. No response reached the client.':p<5.3?'Rewinding the impact to trace the dependency chain.':'Redis restarts. A fresh write and read confirm recovery.';
    if(label.textContent!==text)label.textContent=text;
    if(p>=0&&!finished){track.hidden=reduced;track.value=elapsed}
    if(!finished&&elapsed>=end){
      finished=true;button.hidden=true;open.disabled=false;replay.hidden=false;
      show(true);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
boot().catch(()=>{label.textContent='Unable to verify or render this replay.'});
