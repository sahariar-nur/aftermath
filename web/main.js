import {checkedReplay,evidence} from './evidence.js';
import {city} from './city.js';

const button=document.querySelector('#execute'),label=document.querySelector('#phase');
const open=document.querySelector('#open');
async function boot(){
  const data=await checkedReplay(await (await fetch('/replay.json')).json());
  const show=evidence(data);
  const draw=city(document.querySelector('canvas'),data.nodes,data.edges);
  const run=data.runs[0];
  document.querySelector('#path').textContent=data.nodes.map(n=>n.name).join('  →  ');
  open.onclick=show;open.disabled=false;
  let start=-1,down=-1,finished=false;
  button.disabled=false;
  button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);down=performance.now()};
  button.onpointerup=button.onpointercancel=()=>down=-1;
  window.framesRendered=0;
  function frame(t){
    if(down>=0 && t-down>780){down=-1;start=t;finished=false;button.disabled=true;open.disabled=true}
    const p=start<0?-1:(t-start)/1000;
    const front=p<0?-.4:Math.min(1.65,p*.72,(5.3-p)*.94);
    draw(t/1000,front,Math.min(1,Math.max(0,p-5.3)));
    const text=p<0?'Run 01 · Baseline HTTP '+run.baseline:p<2.3?'Redis stopped':p<3.55?'Read timed out · '+run.outageMs+' ms':p<5.3?'Rewinding':'Restored · HTTP '+run.recovery;
    if(label.textContent!==text)label.textContent=text;
    if(!finished&&p>6.6){finished=true;button.disabled=false;open.disabled=false;show(true)}
    window.framesRendered++;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
boot().catch(()=>{label.textContent='Unable to verify or render this replay.'});
