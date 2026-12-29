// Exercise the real loopback preview using an isolated Chrome profile for every run.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const temp=path.join(root,'test-tmp');
const output=path.join(root,'artifacts','mission-007','qa',new Date().toISOString().replaceAll(':','-'));
const origin='http://127.0.0.1:4177';
const {runs}=JSON.parse(await readFile(path.join(root,'web','replay.json'),'utf8'));
const fallback=process.argv.includes('--fallback');
await mkdir(temp,{recursive:true});
await mkdir(output,{recursive:true});
process.env.TEMP=process.env.TMP=process.env.TMPDIR=temp;

// Observe the renderer's counter, not just the rate at which Chrome schedules callbacks.
function monitor(){
  const record=window.__qa={frames:[],events:[],phases:[]};
  for(const type of ['keydown','keyup','pointerdown','pointerup']){
    document.addEventListener(type,e=>{
      record.events.push({time:performance.now(),type,button:e.target.closest?.('button')?.id,
        input:e.pointerType||e.code,trusted:e.isTrusted});
    },true);
  }
  function tick(){
    const at=performance.now();
    const rendered=Number.isFinite(window.framesRendered)?window.framesRendered:0;
    const button=document.querySelector('#execute');
    if(!record.readyMs && rendered && button && !button.disabled && button.getClientRects().length)
      record.readyMs=at;
    const active=document.querySelector('.chapters span.active')?.textContent;
    if(active && active!==record.phases.at(-1)?.name)
      record.phases.push({name:active,at});
    if(!record.opened && document.querySelector('#proof[open]'))record.opened=at;
    record.frames.push({at,rendered});
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

async function exercise(result){
  const {mobile,reduced,viewport,name}=result;
  const profile=await mkdtemp(path.join(temp,'mission7-qa-'));
  const context=await chromium.launchPersistentContext(profile,{
    executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless:true,viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,
    reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block',downloadsPath:profile,
    args:['--no-first-run','--disable-background-networking','--disable-component-update',
      '--disable-sync','--disable-extensions','--disable-breakpad','--disable-crash-reporter',
      '--disable-domain-reliability','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disk-cache-dir='+path.join(profile,'cache'),...(fallback?['--disable-webgl']:[])]
  });
  const page=context.pages()[0]||await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',error=>result.errors.push(error.message));
  page.on('console',m=>{
    if(['warning','error'].includes(m.type()))result.messages.push({type:m.type(),text:m.text()});
    if(m.type()==='error')result.errors.push(m.text());
  });
  page.on('response',r=>{
    if(r.status()>=400)result.errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname);
  });
  await context.route('**/*',route=>{
    const req=route.request();
    if(new URL(req.url()).origin===origin && ['GET','HEAD'].includes(req.method()))return route.continue();
    result.errors.push('Rejected non-preview request');
    return route.abort();
  });
  const execute=page.locator('#execute');
  const proof=page.locator('#proof');
  const baseline=page.locator('.chapters span').first();
  const capture=stage=>page.screenshot({path:path.join(output,name+'-'+stage+'.png')});
  async function checkWidth(stage){
    const errors=await page.evaluate(()=>{
      const over=[];
      for(const el of document.querySelectorAll('html,body,#proof[open],#proof[open] article,#proof[open] pre')){
        if(el.scrollWidth-el.clientWidth>1)over.push(el.tagName);
      }
      for(const el of document.querySelectorAll('header button,main button,.wordmark,h1,footer,.chapters span,#proof[open] button')){
        const box=el.getBoundingClientRect();
        if(box.width>0 && (box.left< -1||box.right>innerWidth+1))over.push(el.id||el.tagName);
      }
      return over;
    });
    assert.deepEqual(errors,[],stage+' horizontal overflow: '+errors.join(', '));
  }
  const cdp=await context.newCDPSession(page);
  async function hold(duration){
    if(mobile){
      const {x,y,width,height}=await execute.boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2}]});
      await delay(duration);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{
      await execute.focus();
      await page.keyboard.down('Space');
      await delay(duration);
      await page.keyboard.up('Space');
    }
  }
  try{
    await page.addInitScript(monitor);
    await page.goto(origin,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__qa.readyMs);
    result.readyMs=await page.evaluate(()=>window.__qa.readyMs);
    assert.equal(await page.evaluate(()=>document.body.classList.contains('flat')), fallback, 'renderer mismatch');
    result.browser=await page.evaluate(()=>navigator.userAgent);
    assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),reduced);
    assert.equal(await page.locator('#audio').getAttribute('aria-pressed'),'false');
    const audio=page.locator('#audio');
    const skip=page.locator('#skip');
    if(!reduced && await skip.isVisible()){
      await skip.click();
      result.skippedIntro=true;
    }
    await delay(reduced?120:1700);
    await capture('start');
    await checkWidth('start');
    assert.ok(await baseline.evaluate(el=>el.classList.contains('active')));
    if(!reduced){
      await hold(125);
      await delay(980);
      assert.ok(await execute.isEnabled() && await proof.isHidden());
      assert.ok(await baseline.evaluate(el=>el.classList.contains('active')),'brief hold committed a replay');
      result.cancelledBriefHold=true;
    }
    await hold(1100);
    if(!reduced){
      await delay(1250);
      await capture('impact');
      await checkWidth('impact');
      await page.waitForFunction(()=>document.querySelector('.chapters .active')?.textContent==='Rewind');
      await capture('rewind');
    }
    await proof.waitFor({state:'visible'});
    await page.waitForFunction(()=>window.__qa.opened);
    await capture('evidence');
    await checkWidth('evidence');
    for(const [i,run] of runs.entries()){
      await proof.locator('select').selectOption(String(i));
      const fields=await proof.locator('dd').allTextContents();
      assert.deepEqual(fields.map(text=>text.trim()),[
        '200  ·  '+run.baselineMs+' ms','Timeout  ·  '+run.outageMs+' ms',
        '200','404  ·  Empty','200  ·  '+run.recoveryMs+' ms'
      ].map(text=>text.trim()));
      assert.ok((await proof.locator('details').first().locator('pre').textContent()).includes(run.hash));
    }
    await proof.locator('details').first().locator('summary').click();
    await checkWidth('source');
    await page.keyboard.press('Escape');
    await proof.waitFor({state:'hidden'});
    await capture('recovery');
    const replay=page.locator('#replay');
    if(mobile)await replay.tap();else await replay.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.chapters span')?.classList.contains('active')
      && window.__qa.phases.at(-1)?.name==='Baseline');
    assert.ok(await execute.isEnabled(),'execute unavailable after reset');
    await checkWidth('reset');
    await audio.click();
    await page.waitForFunction(()=>document.querySelector('#audio').getAttribute('aria-pressed')==='true');
    await audio.click();
    await page.waitForFunction(()=>document.querySelector('#audio').getAttribute('aria-pressed')==='false');
    result.soundToggle=true;
    result.reset=true;
    const audit=await page.evaluate(()=>window.__qa);
    const press=audit.events.filter(e=>e.button==='execute' && e.type===(mobile?'pointerdown':'keydown')).at(-1);
    assert.ok(press?.trusted && press.input===(mobile?'touch':'Space'),'no trusted hold input');
    result.phases=audit.phases;
    const stages=audit.phases.map(p=>p.name);
    assert.deepEqual(stages,reduced?['Baseline','Recovery','Baseline']:['Baseline','Impact','Rewind','Recovery','Baseline']);
    result.pressToProofMs=audit.opened-press.time;
    assert.ok(result.pressToProofMs>0 && result.pressToProofMs<=12000);
    const frames=audit.frames.filter(f=>f.at>=press.time && f.at<=audit.opened);
    if(!reduced){
      const first=frames[0],last=frames.at(-1);
      result.renderFps=(last.rendered-first.rendered)*1000/(last.at-first.at);
      assert.ok(result.renderFps>0);
    }
    assert.ok(result.readyMs<3000,'first frame with enabled control exceeded 3 s');
    assert.deepEqual(result.errors,[]);
  }finally{
    result.audit=await page.evaluate(()=>window.__qa).catch(()=>null);
    await context.close();
  }
}

console.log(output);
for(const mobile of [false,true])for(const reduced of [false,true]){
  const name=(mobile?'mobile':'desktop')+(reduced?'-reduced':'')+(fallback?'-2d':'');
  const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
  const result={name,viewport,mobile,reduced,fallback,errors:[],messages:[]};
  try{await exercise(result)}catch(error){result.errors.push(String(error.stack||error))}
  if(result.errors.length)process.exitCode=1;
  const {audit,...summary}=result;
  console.log(JSON.stringify(summary));
  await writeFile(path.join(output,name+'.json'),JSON.stringify(result,null,2),{flag:'wx'});
}
