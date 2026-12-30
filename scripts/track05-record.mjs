// Start the live operator first. This captures only its browser tab, never the
// approval terminal. Actual elapsed waits remain in the private recording.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,open,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const root=fileURLToPath(new URL('../',import.meta.url));
assert.equal(path.resolve(root).toLowerCase(),path.resolve('D:/AFTERMATH').toLowerCase());
const origin='http://127.0.0.1:4185';
const temp=path.join(root,'test-tmp');
const base=path.join(root,'artifacts','track05');
process.env.TMP=process.env.TEMP=process.env.TMPDIR=temp;
await mkdir(temp,{recursive:true});
await mkdir(base,{recursive:true});
const out=await mkdtemp(path.join(base,'film-'));
const viewport={width:1920,height:1080};
const report={started:new Date().toISOString(),origin,viewport,audio:false,events:[],errors:[],screenshots:[]};
const contexts=[];
let started,streaming=false;
const mark=event=>{
  const ms=started===undefined?null:Math.round(performance.now()-started);
  report.events.push({event,utc:new Date().toISOString(),ms});
  console.log(JSON.stringify({event,ms}));
};
const video=await open(path.join(out,'flow.webm'),'wx');
const digest=createHash('sha256');
let bytes=0;
console.log(out);

async function launch(mobile){
  const profile=await mkdtemp(path.join(temp,'capture05-'));
  const context=await chromium.launchPersistentContext(profile,{
    executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
    viewport:mobile?{width:390,height:844}:viewport,headless:true,deviceScaleFactor:1,
    serviceWorkers:'block',acceptDownloads:false,downloadsPath:profile,isMobile:mobile,
    hasTouch:mobile,reducedMotion:mobile?'reduce':'no-preference',
    args:['--window-size=2048,1250','--screen-info={2304x1440}','--no-first-run',
      '--disable-background-networking','--disable-sync','--disable-component-update',
      '--disable-extensions','--disable-breakpad','--disable-crash-reporter','--no-proxy-server',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disk-cache-dir='+path.join(profile,'cache'),
      ...(mobile?[]:['--auto-accept-this-tab-capture'])]
  });
  contexts.push(context);
  await context.route('**/*',route=>{
    const req=route.request();
    const url=new URL(req.url());
    if(url.origin===origin && (['GET','HEAD'].includes(req.method()) ||
      (!mobile && req.method()==='POST' && ['/run','/reset'].includes(url.pathname))))return route.continue();
    return route.abort();
  });
  const page=context.pages()[0]??await context.newPage();
  const device=mobile?'mobile':'desktop';
  // Record failures without collecting arbitrary console messages or response bodies.
  page.on('pageerror',()=>report.errors.push(device+' page error'));
  page.on('console',msg=>{if(msg.type()==='error')report.errors.push(device+' console error')});
  page.on('response',res=>{
    if(res.status()>=400)report.errors.push(device+' HTTP '+res.status()+' '+new URL(res.url()).pathname);
  });
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  return page;
}

async function start(page){
  await page.exposeBinding('appendCapture',async({frame},encoded)=>{
    assert.equal(frame,page.mainFrame());
    assert.equal(new URL(frame.url()).origin,origin);
    const chunk=Buffer.from(encoded,'base64');
    bytes+=chunk.length;
    assert(chunk.length<=16*1024*1024 && bytes<=900*1024*1024,'Recording exceeds bounds');
    await video.writeFile(chunk);
    digest.update(chunk);
  });
  report.surface=await page.evaluate(async({width,height})=>{
    const stream=await navigator.mediaDevices.getDisplayMedia({
      preferCurrentTab:true,audio:false,
      video:{displaySurface:'browser',width:{ideal:width,max:width},height:{ideal:height,max:height},frameRate:30}
    });
    const track=stream.getVideoTracks()[0];
    const settings=track.getSettings();
    if(settings.displaySurface!=='browser'||settings.width!==width||settings.height!==height){
      track.stop();
      throw Error('Unexpected tab capture surface or dimensions');
    }
    const mimeType='video/webm;codecs=vp8';
    const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5500000});
    let pending=Promise.resolve(),problem=false,chunks=0;
    const finished=new Promise(resolve=>{recorder.onstop=resolve});
    recorder.onerror=()=>{problem=true};
    recorder.ondataavailable=({data})=>{
      if(!data.size||problem)return;
      pending=pending.then(async()=>{
        const bytes=new Uint8Array(await data.arrayBuffer());
        let binary='';
        for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
        await window.appendCapture(btoa(binary));
        chunks++;
      }).catch(()=>{problem=true});
    };
    window.endCapture=async()=>{
      if(recorder.state==='inactive')problem=true;
      else recorder.stop();
      await finished;
      track.stop();
      await pending;
      return {chunks,problem};
    };
    recorder.start(1000);
    return {width,height,displaySurface:settings.displaySurface,mimeType,frameRate:settings.frameRate};
  },viewport);
  streaming=true;
  started=performance.now();
  mark('capture began');
}
async function stop(page){
  if(!streaming)return;
  streaming=false;
  report.recording=await page.evaluate(()=>window.endCapture());
  mark('capture ended');
  await video.sync();
  report.bytes=bytes;
  report.sha256=digest.digest('hex');
  assert(!report.recording.problem&&bytes>10000&&report.recording.chunks>1,'Incomplete recording');
}
async function shot(page,name){
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
  if(overflow)report.errors.push(name+' horizontal overflow');
  const png=await page.screenshot({path:path.join(out,name+'.png'),timeout:12000});
  report.screenshots.push({name,sha256:createHash('sha256').update(png).digest('hex')});
}
const state=page=>page.evaluate(async()=>(await fetch('/state',{cache:'no-store'})).json());
const phase=(page,name,timeout=30000)=>page.locator('body[data-phase="'+name+'"]').waitFor({timeout});
let desktop;
try{
  desktop=await launch(false);
  await phase(desktop,'idle');
  assert.equal((await state(desktop)).phase,'idle');
  await desktop.evaluate(()=>{
    const times=[];
    const frame=t=>{times.push(t);requestAnimationFrame(frame)};
    requestAnimationFrame(frame);
    window.frameTimes=times;
  });
  await start(desktop);
  await wait(1400);
  await desktop.selectOption('#mib','27');
  await shot(desktop,'01-change');
  await wait(1100);
  mark('run requested');
  await desktop.click('#run');
  await phase(desktop,'approval',30000);
  mark('terminal approval pending');
  await shot(desktop,'02-approval');
  let last='approval';
  const deadline=Date.now()+720000;
  for(;;){
    const value=await desktop.locator('body').getAttribute('data-phase');
    if(value!==last){
      mark(value);
      last=value;
      if(value==='sandbox')await shot(desktop,'03-sandbox');
    }
    if(value==='complete')break;
    assert(!['failed','idle'].includes(value),'Live comparison did not finish');
    assert(Date.now()<deadline,'Timed out waiting for live comparison');
    await wait(350);
  }
  const result=await state(desktop);
  assert.equal(result.phase,'complete');
  assert.equal(result.mib,27);
  assert.ok(result.id);
  report.id=result.id;
  report.commit=result.commit;
  report.traceVerified=result.trace?.verified===true;
  report.evaluationCount=result.evaluations?.length;
  await wait(8000);
  await shot(desktop,'04-decision');
  await desktop.click('#open');
  await desktop.locator('#proof').waitFor({state:'visible'});
  mark('evidence');
  await wait(1300);
  await shot(desktop,'05-evidence');
  const mobile=await launch(true);
  await phase(mobile,'complete');
  await mobile.locator('#tags span').nth(2).waitFor({state:'visible'});
  await mobile.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
  assert.equal((await state(mobile)).id,result.id);
  await shot(mobile,'06-mobile');
  await mobile.click('#open');
  await mobile.locator('#proof').waitFor({state:'visible'});
  await shot(mobile,'07-mobile-evidence');
  const scroll=async(page,top)=>page.locator('#evidence').evaluate((el,top)=>{
    el.scrollTo({top,behavior:'smooth'});
  },top);
  const article=desktop.locator('#evidence');
  const {height,max}=await article.evaluate(el=>({height:el.clientHeight,max:el.scrollHeight-el.clientHeight}));
  assert(height>0);
  for(let i=0;i<max;){
    i=Math.min(i+height*0.78,max);
    await scroll(desktop,i);
    await wait(2800);
  }
  // Return to the actual trace rather than assuming it sits at the bottom.
  const traceId=result.trace?.traceId;
  if(traceId){
    for(const page of [desktop,mobile]){
      await page.locator('#evidence').evaluate((el,id)=>{
        const child=[...el.querySelectorAll('*')].reverse().find(n=>n.textContent.includes(id));
        if(child)child.scrollIntoView({block:'center',behavior:'smooth'});
      },traceId.slice(0,8));
    }
  }
  await wait(1000);
  mark('trace and evaluations');
  await shot(desktop,'08-trace-evals');
  await shot(mobile,'09-mobile-trace-evals');
  const text=await article.innerText();
  report.traceShown=!!traceId && text.includes(traceId.slice(0,8));
  report.scoresShown=result.evaluations?.every(e=>Number.isFinite(e.score)&&text.includes(String(e.score)));
  await wait(3200);
  await mobile.click('#close');
  await desktop.click('#close');
  await desktop.locator('#proof').waitFor({state:'hidden'});
  await wait(1500);
  await desktop.click('#reset');
  await phase(desktop,'idle');
  await phase(mobile,'idle');
  assert.equal((await state(desktop)).phase,'idle');
  mark('reset verified');
  await wait(2000);
  await shot(desktop,'10-reset');
  await stop(desktop);
  report.animation=await desktop.evaluate(()=>{
    const t=window.frameTimes;
    return {callbacks:t.length,meanRafHz:1000*(t.length-1)/(t.at(-1)-t[0])};
  });
  assert.deepEqual(report.errors,[]);
  assert(report.traceVerified&&report.traceShown&&report.evaluationCount===3&&report.scoresShown,
    'Trace or evaluations missing');
  report.complete=true;
  console.log(JSON.stringify({out,id:result.id,bytes,sha256:report.sha256,animation:report.animation}));
}catch(error){
  report.errors.push(error.name);
  throw error;
}finally{
  if(streaming)await stop(desktop).catch(()=>report.errors.push('Capture interrupted'));
  await video.close();
  await Promise.allSettled(contexts.map(c=>c.close()));
  await writeFile(path.join(out,'capture.json'),JSON.stringify(report,null,2),{flag:'wx'});
}
