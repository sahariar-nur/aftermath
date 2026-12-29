import * as T from './three.module.js';

const vertexShader = `
uniform float front, time, recovery, scale, rewind;
attribute vec4 meta;
varying vec4 light; varying float blur;
void main(){
  float seed=meta.x, level=meta.y, delay=meta.z, type=meta.w;
  vec3 p=position;
  float local=front-delay;
  // Only the three service towers and the two recorded links carry state.
  float service=1.-step(.5,type);
  float beam=1.-step(.5,abs(type-2.));
  float chain=service+beam;
  float hit=smoothstep(0.,.22,local)*chain;
  float flare=exp(-abs(local)*19.)*chain;
  float block=floor(position.y*2.3);
  vec3 shear=vec3(sin(block*4.),.44*block,cos(block*7.));
  p+=shear*service*hit*.105*smoothstep(0.,1.4,position.y);
  p.y+=flare*.075+.012*sin(time*1.7+seed*6.);
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  // Delay increases from Redis to the proxy. Flip both travel and the
  // asymmetric tail at rewind so the brightest point always leads.
  float phase=front<0. ? time*.74+delay*2.7 : local*2.7*(1.-2.*rewind);
  float pulse=exp(-fract(phase)*6.)*beam;
  float bright=(.76+.24*sin(seed*80.+time*1.8))*level;
  vec3 ice=mix(vec3(.19,.44,.82),vec3(.78,.9,1.),min(1.,level*.71));
  vec3 tone=mix(ice,vec3(1.,.53,.155),min(1.,hit*1.6+flare));
  tone=mix(tone,vec3(.3,.94,.73),recovery*chain);
  tone=mix(tone,vec3(.75,.89,1.),rewind*pulse);
  tone*=min(1.,.54+.38*bright+.32*pulse+.23*flare);
  blur=smoothstep(3.,12.,abs(-mv.z-19.));
  float opacity=min(.94,bright*.84+.46*pulse+.18*flare)*(1.-.65*blur);
  gl_PointSize=clamp((1.45+level+flare*.85+pulse*1.85+2.*blur)*scale*20./-mv.z,1.,6.);
  #ifdef HALO
    gl_PointSize*=6.;
    opacity*=.065;
  #endif
  light=vec4(tone,opacity);
}`;
const fragmentShader = `
varying vec4 light; varying float blur;
void main(){
  vec2 c=gl_PointCoord-.5;
  float r=dot(c,c);
  gl_FragColor=vec4(light.rgb,light.a*exp(-r*(14.-6.*blur)));
}`;

export function city(canvas, nodes, edges) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:false,powerPreference:'high-performance'});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.1,100);
  const positions=[], attributes=[];
  const sites={proxy:[-4,.8],api:[0,-1.4],redis:[4,1.3]};
  let state=71;
  const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  function dot(x,y,z,level,delay,type){
    positions.push(x,y,z);
    attributes.push(rnd(),level,delay,type);
  }
  for(const [i,{id}] of nodes.entries()){
    const [x,z]=sites[id];
    for(let a=-4;a<=4;a++) for(let b=-4;b<=4;b++){
      const d=Math.hypot(a,b);
      if(d>4.5 || (d>2&&rnd()<.25)) continue;
      const cx=x+.46*a+.18*b, cz=z+.46*b-.18*a;
      const h=d===0?[2.7,4.6,3.15][i]:(.4+2.9*rnd()**2)*Math.exp(-.26*d);
      const w=d===0?.34:.09+rnd()*.09;
      const type=d===0?0:1;
      for(let k=0;k<h*240;k++){
        const side=k%4,u=rnd()*2-1,v=rnd();
        const dx=side<2?u:side===2?-1:1,dz=side>=2?u:side===0?-1:1;
        const y=k%11===0?h:Math.round(h*v*17)/17;
        dot(cx+w*(dx+.35*dz),y,cz+w*(dz-.35*dx),.35+rnd()*.95,.18+(2-i)*.37+.02*y,type);
      }
      // Group windows into narrow, stepped towers with a bright cornice.
      if(d<2.3||h>1.1){
        for(let k=0;k<4;k++){
          const dx=k%2?1:-1,dz=k<2?1:-1;
          for(let n=0;n<42*h;n++){
            const y=n/42;
            dot(cx+w*(dx+.35*dz),y,cz+w*(dz-.35*dx),.85+rnd()*.5,.18+(2-i)*.37+.02*y,type);
          }
          for(let n=-1;n<1;n+=.065){
            const u=k%2?n:dx*dz,v=k%2?dz:n;
            dot(cx+w*(u+.35*v),h,cz+w*(v-.35*u),1.04,.18+(2-i)*.37+.02*h,type);
          }
        }
      }
      for(let k=0;k<65;k++)dot(cx+rnd()*.42,0,cz+rnd()*.42,.15+rnd()*.45,0,1);
    }
  }
  for(const [i,{from,to}] of edges.entries()){
    const [x,z]=sites[from], [ex,ez]=sites[to];
    for(let k=0;k<2700;k++){
      const s=rnd(),t=k%6;
      dot(x+(ex-x)*s,.5+Math.sin(Math.PI*s)*(1.5+t*.13),z+(ez-z)*s+t*.035,.4+rnd()*.55,.18+(2-i-s)*.37,2);
    }
  }
  // A fine field of luminous street lines and drifts of suspended dust.
  for(let i=0;i<24000;i++){
    let x=(rnd()-.5)*16,z=(rnd()-.5)*13;
    if(Math.abs(x/8)**2+Math.abs(z/6.5)**2>1)continue;
    if(i%2)x=Math.round(x*3)/3;else z=Math.round(z*3)/3;
    dot(x+.28*z,.01,z-.24*x,.16+rnd()*.55, .55-x*.087,1);
  }
  for(let i=0;i<7400;i++)dot(rnd()*32-19,rnd()*14-6,rnd()*20-13,.1+.66*rnd()**3,8,3);
  for(let k=0;k<22;k++)for(let i=0;i<650;i++){
    const s=rnd(),x=s*20-11;
    const z=2+Math.sin(2*s+1.7+k*.023)*4+k*.097;
    dot(x,(Math.sin(s*12+k*.15)*.3-.53)*1.6,z,.15+.63*rnd(),.55-x*.087,1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('meta',new T.Float32BufferAttribute(attributes,4));
  const uniforms=Object.fromEntries(['front','time','recovery','scale','rewind'].map(k=>[k,{value:0}]));
  // Source-over compositing keeps dense overlaps within the chosen palette.
  const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false});
  scene.add(new T.Points(geo,mat));
  // A sparse second pass scatters light around the brightest samples.
  const halos=new T.BufferGeometry();
  const glowPoints=[],glowMeta=[];
  for(let i=0;i<positions.length/3;i+=9){
    if(attributes[i*4+1]<.75)continue;
    glowPoints.push(...positions.slice(i*3,i*3+3));
    glowMeta.push(...attributes.slice(i*4,i*4+4));
  }
  halos.setAttribute('position',new T.Float32BufferAttribute(glowPoints,3));
  halos.setAttribute('meta',new T.Float32BufferAttribute(glowMeta,4));
  const halo=new T.ShaderMaterial({uniforms,vertexShader:'#define HALO\n'+vertexShader,
    fragmentShader,transparent:true,depthWrite:false});
  const diffusion=new T.Points(halos,halo);
  diffusion.renderOrder=-1;
  scene.add(diffusion);
  const ring=new T.Mesh(new T.RingGeometry(.986,1,160),new T.MeshBasicMaterial({color:0xff9a37,side:T.DoubleSide,transparent:true,depthWrite:false}));
  ring.rotation.x=-Math.PI/2; ring.position.set(4,.1,1.3); scene.add(ring);
  const tags=document.querySelector('#tags');
  const markers=nodes.map(({id,name},i)=>{
    const el=document.createElement('span');
    el.textContent=name;
    tags.append(el);
    return {el,point:new T.Vector3(sites[id][0],[2.95,4.85,3.4][i],sites[id][1])};
  });
  let ratio=1,quality=1,w,h,compact;
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;compact=matchMedia("(max-aspect-ratio: 11/10)").matches;
    camera.aspect=w/h;
    camera.setViewOffset(w,h,compact?0:-.175*w,compact?0:-.025*h,w,h);
    ratio=Math.min(devicePixelRatio,1.45)*quality;
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
    uniforms.scale.value=ratio*Math.min(1.3,Math.max(.58,h/900));
  }
  resize();addEventListener('resize',resize);
  let last=0,dt=0,count=0;
  const fixed=new URLSearchParams(location.search).get('render')==='1';
  return (t,front,recovery,intro=1,reverse=false)=>{
    const now=performance.now();
    if(!fixed && last && now-last<150){dt+=now-last;count++}
    last=now;
    if(count>=48){
      const avg=dt/count;
      const next=avg>21?Math.max(.55,quality-.15):avg<17.4?Math.min(1,quality+.05):quality;
      if(next!==quality){quality=next;resize()}
      canvas.dataset.quality=quality.toFixed(2);
      count=dt=0;
    }
    uniforms.time.value=t;
    uniforms.front.value=front;
    uniforms.recovery.value=recovery;
    uniforms.rewind.value=reverse?1:0;
    ring.visible=front>0;
    ring.scale.setScalar(Math.max(.01,front*7));
    ring.material.color.setHex(reverse?0xa1caff:0xff9a37);
    ring.material.opacity=.35*Math.max(0,1-front/1.65);
    const zoom=Math.max(0,front)/1.65;
    const distance=Math.max(1.04, (compact?1.29:1.86)/camera.aspect)*(1-zoom*.095+.24*(1-intro));
    const angle=.12*Math.sin(t*.12)+zoom*.15-(1-intro)*.26;
    camera.position.set(Math.sin(angle)*18*distance,(7.5+zoom*3)*distance,Math.cos(angle)*18*distance);
    camera.lookAt(0,1.1,0);
    renderer.render(scene,camera);
    for(const {el,point} of markers){
      const p=point.clone().project(camera);
      el.style.left=Math.min(w-54,Math.max(54,(p.x+1)*w*.5))+'px';
      el.style.top=Math.max(compact?46:Math.max(72,h*.18),(1-p.y)*h*.5)+'px';
    }
  };
}
