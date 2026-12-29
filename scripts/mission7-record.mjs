/**
 * Record only the local tab's compositor. Use the captured tab's original timestamps,
 * preserving gaps between VP8 frames.
 * Start npm run experience first. Requires local Chrome with WebCodecs.
 */
import { chromium } from 'playwright-core';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';

const url = 'http://127.0.0.1:4177';
const root = fileURLToPath(new URL('../',import.meta.url));
const temp = path.join(root,'test-tmp');
const base = path.join(root,'artifacts','mission-007','recordings');
const viewport = {width:1280,height:800};
const started = new Date().toISOString();

// WebM with millisecond timecodes, one VP8 track, a cluster per keyframe
// and a seek index. Frame payloads are the unmodified VideoEncoder outputs.
function uint(n) {
  const length = Math.max(1,Math.ceil(Math.log2(n+1)/8));
  const bytes = Buffer.alloc(length);
  bytes.writeUIntBE(n,0,length);
  return bytes;
}
function ebml(id,...parts) {
  const body = Buffer.concat(parts);
  const n = body.length;
  const width = n<127 ? 1 : n<16383 ? 2 : n<2097151 ? 3 : 4;
  assert(n < 2**28-1);
  const size = Buffer.alloc(width);
  size.writeUIntBE(n+2**(width*7),0,width);
  return Buffer.concat([Buffer.from(id,'hex'),size,body]);
}
function mux(frames, durationMs) {
  const app = Buffer.from('AFTERMATH');
  const header = ebml('1a45dfa3',ebml('4286',uint(1)),ebml('42f7',uint(1)),
    ebml('42f2',uint(4)),ebml('42f3',uint(8)),ebml('4282',Buffer.from('webm')),
    ebml('4287',uint(4)),ebml('4285',uint(2)));
  const length = Buffer.alloc(8);
  length.writeDoubleBE(durationMs);
  const info = ebml('1549a966',ebml('2ad7b1',uint(1000000)),ebml('4489',length),
    ebml('4d80',app),ebml('5741',app));
  const track = ebml('1654ae6b',ebml('ae',ebml('d7',uint(1)),ebml('73c5',uint(1)),
    ebml('83',uint(1)),ebml('86',Buffer.from('V_VP8')),
    ebml('e0',ebml('b0',uint(viewport.width)),ebml('ba',uint(viewport.height)))));
  const clusters=[], cues=[];
  let offset=info.length+track.length;
  assert(frames[0].key && frames[0].ms===0);
  for(let i=0;i<frames.length;) {
    const start=frames[i].ms;
    const blocks=[ebml('e7',uint(start))];
    do {
      const {ms,key,data}=frames[i++];
      const block=Buffer.from([0x81,0,0,key?0x80:0]);
      block.writeInt16BE(ms-start,1);
      blocks.push(ebml('a3',block,Buffer.from(data,'base64')));
    } while(i<frames.length&&!frames[i].key);
    const cluster=ebml('1f43b675',...blocks);
    clusters.push(cluster);
    cues.push(ebml('bb',ebml('b3',uint(start)),ebml('b7',ebml('f7',uint(1)),ebml('f1',uint(offset)))));
    offset+=cluster.length;
  }
  return Buffer.concat([header,ebml('18538067',info,track,...clusters,ebml('1c53bb6b',...cues))]);
}

await mkdir(temp,{recursive:true});
await mkdir(base,{recursive:true});
const out=await mkdtemp(path.join(base,started.replaceAll(':','-')+'-'));
process.env.TMP=process.env.TEMP=process.env.TMPDIR=temp;
const profile=await mkdtemp(path.join(temp,'capture7-'));
const report={started,viewport,url,errors:[],events:[],audio:false};
const context=await chromium.launchPersistentContext(profile,{
  executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
  viewport,headless:true,deviceScaleFactor:1,serviceWorkers:'block',downloadsPath:profile,
  args:['--auto-accept-this-tab-capture','--window-size=1440,960','--screen-info={1600x1000}','--no-first-run','--disable-background-networking','--disable-sync','--disable-component-update',
    '--disable-extensions','--disable-breakpad','--disable-crash-reporter','--no-proxy-server',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disk-cache-dir='+path.join(profile,'cache')]
});
try {
  await context.route('**/*',route=>{
    const req=route.request();
    if(new URL(req.url()).origin!==url||!['GET','HEAD'].includes(req.method())) return route.abort();
    return route.continue();
  });
  const page=context.pages()[0]??await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') report.errors.push(m.text().slice(0,300));});
  page.on('response',r=>{if(r.status()>=400)report.errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname);});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const mark=event=>report.events.push({event,utc:new Date().toISOString()});
  await page.waitForFunction(()=>window.framesRendered>0);
  assert.equal(await page.locator('body.flat').count(),0,'WebGL required for this recording');
  await page.evaluate(()=>{
    const active=()=>document.querySelector('.chapters .active').textContent;
    window.recordedPhases=[active()];
    new MutationObserver(()=>{
      const name=active();
      if(name!==window.recordedPhases.at(-1))window.recordedPhases.push(name);
    }).observe(document.querySelector('.chapters'),{attributes:true,subtree:true,attributeFilter:['class']});
  });
  report.surface=await page.evaluate(async viewport=>{
    const stream=await navigator.mediaDevices.getDisplayMedia({
      preferCurrentTab:true,audio:false,
      video:{displaySurface:'browser',width:{ideal:1280,max:1280},height:{ideal:800,max:800},frameRate:30}
    });
    const track=stream.getVideoTracks()[0];
    const {displaySurface,width,height}=track.getSettings();
    if(displaySurface!=='browser'||width!==viewport.width||height!==viewport.height){
      track.stop();throw Error('unexpected capture surface '+displaySurface+' '+width+'x'+height);
    }
    const reader=new MediaStreamTrackProcessor({track}).readable.getReader();
    const frames=[];
    let first, last=-1, lastKey=-1000, failure, total=0;
    const encoder=new VideoEncoder({
      output(chunk){
        const data=new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);total+=data.length;
        if(total>70e6){failure=Error('recording exceeds limit');return}
        let binary='';
        for(let i=0;i<data.length;i+=16384)binary+=String.fromCharCode(...data.subarray(i,i+16384));
        frames.push({ms:chunk.timestamp/1000,key:chunk.type==='key',data:btoa(binary)});
      },
      error(e){failure=e}
    });
    encoder.configure({codec:'vp8',width,height,bitrate:8000000,framerate:30,latencyMode:'realtime'});
    const read=async()=>{
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        first??=value.timestamp;
        const ms=Math.round((value.timestamp-first)/1000);
        if(ms>last&&encoder.encodeQueueSize<5){
          const frame=new VideoFrame(value,{timestamp:ms*1000});
          const key=ms-lastKey>=1000;
          if(key)lastKey=ms;
          encoder.encode(frame,{keyFrame:key});
          frame.close();last=ms;
        }
        value.close();
      }
    };
    const reading=read();
    window.stopTabCapture=async()=>{
      await reader.cancel();track.stop();await reading;
      await encoder.flush();encoder.close();
      if(failure)throw failure;
      return frames;
    };
    return {displaySurface,width,height};
  },viewport);
  mark('capture began');
  await sleep(700);
  if(await page.locator('#skip').isVisible()) {
    await page.locator('#skip').click({timeout:1500}).catch(async e=>{
      if(await page.locator('#skip').isVisible()) throw e;
    });
  }
  await page.locator('#execute').hover({timeout:8000});
  await sleep(900);
  await page.mouse.down();
  mark('hold');
  await sleep(1100);
  await page.mouse.up();
  mark('release');
  const proof=page.locator('dialog#proof');
  await proof.waitFor({state:'visible',timeout:15000});
  mark('evidence visible');
  await sleep(3200);
  await page.keyboard.press('Escape');
  await proof.waitFor({state:'hidden',timeout:2500});
  mark('evidence closed');
  await sleep(1200);
  const frames=await page.evaluate(()=>window.stopTabCapture());
  report.phases=await page.evaluate(()=>window.recordedPhases);
  assert.deepEqual(report.phases,['Baseline','Impact','Rewind','Recovery']);
  mark('capture ended');
  assert(frames.length>30 && frames.at(-1).ms<30000,'capture outside limits');
  assert.deepEqual(report.errors,[]);
  report.frameTimesMs=frames.map(f=>f.ms);
  report.durationMs=frames.at(-1).ms+33;
  report.captureFps=1000*(frames.length-1)/frames.at(-1).ms;
  // Isolate encoding and playback from the page under test.
  const studio=await context.newPage();
  await studio.route(url+'/encode',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Local recording check</title>'}));
  await studio.goto(url+'/encode');
  await page.close();
  const video=mux(frames,report.durationMs);
  report.sha256=createHash('sha256').update(video).digest('hex');
  await writeFile(path.join(out,'flow.webm'),video,{flag:'wx'});
  await studio.route(url+'/recording',r=>r.fulfill({contentType:'video/webm',body:video}));
  report.playback=await studio.evaluate(async()=>{
    const v=document.createElement('video');
    v.muted=true;
    const waitFor=type=>new Promise((resolve,reject)=>{
      v.addEventListener(type,()=>resolve(),{once:true});
      v.onerror=()=>reject(Error('video decode failed'));
      setTimeout(()=>reject(Error('video timeout: '+type)),35000);
    });
    const ready=waitFor('loadeddata');
    v.src=URL.createObjectURL(await (await fetch('/recording')).blob());
    document.body.append(v);
    await ready;
    const ended=waitFor('ended');
    await v.play();
    await ended;
    const quality=v.getVideoPlaybackQuality();
    return {width:v.videoWidth,height:v.videoHeight,duration:v.duration,ended:v.ended,
      frames:quality.totalVideoFrames,dropped:quality.droppedVideoFrames};
  });
  assert.equal(report.playback.width,viewport.width);
  assert.equal(report.playback.height,viewport.height);
  assert(Math.abs(report.durationMs-report.playback.duration*1000)<50);
  assert(report.playback.ended);
  assert.equal(report.playback.frames,frames.length);
  console.log(JSON.stringify({out,frames:frames.length,captureFps:report.captureFps,playback:report.playback,sha256:report.sha256}));
} catch(e) {
  report.errors.push(String(e));
  throw e;
} finally {
  await context.close();
  await writeFile(path.join(out,'capture.json'),JSON.stringify(report,null,2),{flag:'wx'});
}
