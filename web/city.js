import * as T from './three.module.js';

const vertexShader = `
uniform float front, time, recovery, scale;
attribute vec4 meta;
varying vec3 tone;
void main(){
  float seed=meta.x, level=meta.y, delay=meta.z, type=meta.w;
  vec3 p=position;
  float local=front-delay;
  float hit=smoothstep(0.,.45,local);
  float flare=exp(-abs(local)*13.);
  vec3 drift=vec3(sin(seed*287.),sin(seed*917.)*.7+.6,cos(seed*479.));
  p+=drift*hit*(.2+position.y*.85)*step(type,1.);
  p.y+=.015*sin(time*1.7+seed*6.);
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  float beam=step(1.5,type);
  float pulse=pow(max(0.,sin(delay*17.-time*3.)),10.)*beam;
  float bright=(.74+.26*sin(seed*80.+time*1.8))*level;
  tone=mix(vec3(.43,.68,.99),vec3(1.,.52,.13),min(1.,hit*1.5+flare));
  tone=mix(tone,vec3(.33,1.,.78),recovery);
  tone*=bright*(1.+pulse+flare*2.5);
  gl_PointSize=clamp((1.7+level+flare*2.+pulse)*scale*18./-mv.z,1.,8.);
}`;
const fragmentShader = `
varying vec3 tone;
void main(){
  vec2 c=gl_PointCoord-.5;
  float r=dot(c,c);
  gl_FragColor=vec4(tone,exp(-r*15.));
}`;

export function city(canvas, nodes, edges) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:false,powerPreference:'high-performance'});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.1,100);
  const positions=[], attributes=[];
  const sites={proxy:[-4,-.5],api:[0,1],redis:[4,-1]};
  let state=71;
  const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  function dot(x,y,z,level,delay,type=0){
    positions.push(x,y,z);
    attributes.push(rnd(),level,delay,type);
  }
  for(const [i,{id}] of nodes.entries()){
    const [x,z]=sites[id];
    for(let a=-4;a<=4;a++) for(let b=-4;b<=4;b++){
      const d=Math.hypot(a,b);
      if(d>4.5 || (d>2&&rnd()<.25)) continue;
      const cx=x+.46*a+.18*b, cz=z+.46*b-.18*a;
      const h=d===0?[3.4,4.8,3.9][i]:(.4+2.9*rnd()**2)*Math.exp(-.26*d);
      const w=d===0?.31:.09+rnd()*.09;
      for(let k=0;k<h*145;k++){
        const side=k%4,u=rnd()*2-1,v=rnd();
        const dx=side<2?u:side===2?-1:1,dz=side>=2?u:side===0?-1:1;
        const y=k%11===0?h:Math.round(h*v*21)/21;
        dot(cx+w*(dx+.35*dz),y,cz+w*(dz-.35*dx),.35+rnd()*.7, .18+(2-i)*.37+.04*d+.02*y);
      }
      for(let k=0;k<50;k++)dot(cx+rnd()*.42,0,cz+rnd()*.42,.15+rnd()*.45,.18+(2-i)*.37+.04*d);
    }
  }
  for(const [i,{from,to}] of edges.entries()){
    const [x,z]=sites[from], [ex,ez]=sites[to];
    for(let k=0;k<2200;k++){
      const s=rnd(),t=k%6;
      dot(x+(ex-x)*s,.5+Math.sin(Math.PI*s)*(1.5+t*.13),z+(ez-z)*s+t*.035,.4+rnd()*.55,.18+(2-i-s)*.37,2);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('meta',new T.Float32BufferAttribute(attributes,4));
  const uniforms=Object.fromEntries(['front','time','recovery','scale'].map(k=>[k,{value:0}]));
  const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  scene.add(new T.Points(geo,mat));
  const ring=new T.Mesh(new T.RingGeometry(.986,1,160),new T.MeshBasicMaterial({color:0xff9a37,side:T.DoubleSide,transparent:true,depthWrite:false}));
  ring.rotation.x=-Math.PI/2; ring.position.set(4,.1,-1); scene.add(ring);
  let ratio=1;
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    ratio=Math.min(devicePixelRatio,1.5);
    renderer.setPixelRatio(ratio); renderer.setSize(innerWidth,innerHeight,false);
    uniforms.scale.value=ratio;
  }
  resize();addEventListener('resize',resize);
  return (t,front,recovery)=>{
    uniforms.time.value=t;
    uniforms.front.value=front;
    uniforms.recovery.value=recovery;
    ring.visible=front>0;ring.scale.setScalar(Math.max(.01,front*7));ring.material.opacity=.7*Math.max(0,1-front/1.65);
    camera.position.set(Math.sin(t*.15)*1.4,8,16);camera.lookAt(0,1.25,0);
    renderer.render(scene,camera);
  };
}
