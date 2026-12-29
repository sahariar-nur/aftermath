import {city} from './city.js';
const draw=city(document.querySelector('canvas'),['proxy','api','redis'].map(id=>({id})),[{from:'proxy',to:'api'},{from:'api',to:'redis'}]);
const button=document.querySelector('#execute'),label=document.querySelector('#phase');
let start=-1,down=-1;
button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);down=performance.now()};
button.onpointerup=button.onpointercancel=()=>down=-1;
window.framesRendered=0;
function frame(t){
  if(down>=0 && t-down>780){down=-1;start=t}
  const p=start<0?-1:(t-start)/1000;
  const front=p<0?-.4:Math.min(1.65,p*.72,(5.3-p)*.94);
  draw(t/1000,front,Math.min(1,Math.max(0,p-5.3)));
  label.textContent=p<0?'Particle study':p<2.3?'Shockwave':p<3.55?'Freeze':p<5.3?'Rewind':'Restored';
  window.framesRendered++;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
