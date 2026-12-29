import {checkedReplay,evidence} from './evidence.js';
import {city} from './city.js';
import {effects} from './sound.js';

const $=selector=>document.querySelector(selector);
const button=$('#execute'),label=$('#phase'),open=$('#open');
const chapters=[...document.querySelectorAll('.chapters span')];
const sweep=effects($('#audio'));

async function boot(){
  const data=await checkedReplay(await (await fetch('/replay.json')).json());
  const show=evidence(data);
  const draw=city($('#sky'),data.nodes,data.edges);
  const run=data.runs[0];
  open.onclick=show;open.disabled=false;
  let start=-1,down=-1,finished=false,chapter=-1;
  button.disabled=false;
  button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);down=performance.now()};
  button.onpointerup=button.onpointercancel=()=>down=-1;
  const born=performance.now();
  window.framesRendered=0;
  function frame(t){
    const charge=down<0?0:Math.max(0,(t-down)/850);
    button.style.setProperty('--charge',Math.min(1,charge));
    if(charge>=1){
      down=-1;start=t;finished=false;button.disabled=true;open.disabled=true;
      sweep(1400,70,2.8);
    }
    const p=start<0?-1:(t-start)/1000;
    const front=p<0?-.4:Math.max(-.4,Math.min(1.65,p*.72,(5.3-p)*.94));
    const intro=1-(1-Math.max(0,Math.min(1,(t-born)/1550)))**3;
    const clock=p<2.3?(t-born)/1000:((start-born)/1000+2.3-Math.max(0,Math.min(1,p-3.55))*1.7+Math.max(0,p-5.3));
    draw(clock,front,Math.min(1,Math.max(0,p-5.3)),intro);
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
    if(!finished&&p>6.75){finished=true;button.disabled=false;open.disabled=false;show(true)}
    window.framesRendered++;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
boot().catch(()=>{label.textContent='Unable to verify or render this replay.'});
