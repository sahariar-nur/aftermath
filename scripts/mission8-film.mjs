// Offline, frame-by-frame export of the actual presenter. Wall-clock rendering
// speed includes JPEG transport and encoding, so measure interactive FPS separately.
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { access, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { preview } from './mission7-serve.mjs';
import { duration } from '../web/story.js';

const args=process.argv.slice(2);
const review=args.length===1 && args[0]==='--review';
assert(!args.length || review,'Usage: node scripts/mission8-film.mjs [--review]');
const root=fileURLToPath(new URL('../',import.meta.url));
const temp=path.join(root,'test-tmp');
const base=path.join(root,'artifacts','mission-008','film');
const ffmpeg=path.join(temp,'m8-media','node_modules','@ffmpeg-installer','win32-x64','ffmpeg.exe');
const viewport={width:1920,height:1080};
const fps=review?1:60;
const frames=duration*fps/1000;
assert.equal(duration,75000);
await access(ffmpeg);
await mkdir(base,{recursive:true});
process.env.TEMP=process.env.TMP=process.env.TMPDIR=temp;
const profile=await mkdtemp(path.join(temp,'m8-film-'));
const started=new Date().toISOString();
const out=await mkdtemp(path.join(base,started.replaceAll(':','-')+'-'));
const file=path.join(out,review?'review.mp4':'demo.mp4');
const info={started,file,review,viewport,fps,durationMs:duration,frames:0,adjacentRepeats:0,errors:[],warnings:[]};
console.log(file);
const server=preview(0);
let context,encoder,closed;
try{
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  context=await chromium.launchPersistentContext(profile,{
    executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless:true,viewport,deviceScaleFactor:1,serviceWorkers:'block',downloadsPath:profile,
    reducedMotion:'no-preference',
    args:['--no-first-run','--disable-background-networking','--disable-component-update',
      '--disable-sync','--disable-extensions','--disable-breakpad','--disable-crash-reporter',
      '--disable-domain-reliability','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disk-cache-dir='+path.join(profile,'cache'),'--disable-background-timer-throttling',
      '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']
  });
  await context.route('**/*',route=>{
    const req=route.request();
    if(new URL(req.url()).origin===origin && ['GET','HEAD'].includes(req.method()))return route.continue();
    info.errors.push('Rejected non-preview request');
    return route.abort();
  });
  const page=context.pages()[0]||await context.newPage();
  page.on('pageerror',e=>info.errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)info.errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname)});
  page.on('console',m=>{
    if(m.type()==='error')info.errors.push(m.text());
    if(m.type()==='warning' && info.warnings.length<10)info.warnings.push(m.text());
  });
  await page.goto(origin+'/?present=1&render=1');
  await page.waitForFunction(()=>typeof window.renderFrame==='function',null,{timeout:15000});
  await page.evaluate(async()=>{await document.fonts.ready});
  const checkCanvas=async()=>{
    const size=await page.evaluate(()=>{
      const sky=document.querySelector('#sky');
      if(document.body.classList.contains('flat'))throw Error('WebGL required for film');
      return {width:sky.width,height:sky.height};
    });
    assert.deepEqual(size,viewport,'WebGL backing dimensions changed during export');
  };
  const cdp=await context.newCDPSession(page);
  encoder=spawn(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-n',
    '-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
    '-an','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16',
    '-pix_fmt','yuv420p','-movflags','+faststart',file],
    {windowsHide:true,stdio:['pipe','ignore','pipe']});
  closed=new Promise(resolve=>encoder.once('close',resolve));
  encoder.on('error',e=>info.errors.push(e.message));
  encoder.stdin.on('error',e=>info.errors.push(e.message));
  encoder.stderr.on('data',chunk=>info.errors.push(chunk.toString().slice(0,500)));
  const start=performance.now();
  let previous;
  for(let i=0;i<frames;i++){
    if(info.errors.length)throw Error(info.errors[0]);
    await page.evaluate(ms=>window.renderFrame(ms),i*1000/fps);
    if(i===0 || i===frames-1)await checkCanvas();
    const {data}=await cdp.send('Page.captureScreenshot',{
      format:'jpeg',quality:94,fromSurface:true,optimizeForSpeed:true
    });
    const jpeg=Buffer.from(data,'base64');
    if(previous?.equals(jpeg))info.adjacentRepeats++;
    previous=jpeg;
    if(!encoder.stdin.write(jpeg))await once(encoder.stdin,'drain');
    info.frames++;
    if(info.frames===30 || info.frames%300===0){
      const seconds=(performance.now()-start)/1000;
      console.log(JSON.stringify({frames:info.frames,of:frames,seconds:Math.round(seconds),
        remainingSeconds:Math.round(seconds*(frames-info.frames)/info.frames)}));
    }
  }
  encoder.stdin.end();
  assert.equal(await closed,0,'FFmpeg encoding failed');
  await checkCanvas();
  assert.deepEqual(info.errors,[]);
  assert.equal(info.frames,frames);
  assert.ok(info.adjacentRepeats<frames-1,'all captured frames identical');
  // Decode the complete file at its original cadence without frame conversion.
  const {stdout,stderr}=await promisify(execFile)(ffmpeg,[
    '-nostdin','-hide_banner','-xerror','-nostats','-progress','pipe:1','-i',file,
    '-map','0:v:0','-vsync','0','-f','null','-'
  ],{windowsHide:true});
  const stream=stderr.split(/\r?\n/).find(line=>line.includes('Video: h264'));
  const decoded=Number([...stdout.matchAll(/^frame=\s*(\d+)/gm)].at(-1)?.[1]);
  info.verification={stream,decoded};
  assert.match(stream,/1920x1080/);
  assert.ok(stream.includes(' '+fps+' fps'),'unexpected frame rate');
  assert.match(stderr,/Duration: 00:01:15\.00/);
  assert.equal(decoded,frames);
  assert.match(stdout,/progress=end/);
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(file))hash.update(chunk);
  info.sha256=hash.digest('hex');
  console.log(JSON.stringify(info));
}catch(error){
  info.errors.push(String(error));
  throw error;
}finally{
  if(encoder && encoder.exitCode===null){encoder.kill();await closed}
  await context?.close();
  server.close();
  info.finished=new Date().toISOString();
  await writeFile(path.join(out,'film.json'),JSON.stringify(info,null,2),{flag:'wx'});
}
