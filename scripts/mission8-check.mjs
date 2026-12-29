// Test the normal presenter entry point and controls with external traffic blocked.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { preview } from './mission7-serve.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const temp=path.join(root,'test-tmp');
const out=path.join(root,'artifacts','mission-008','qa',new Date().toISOString().replaceAll(':','-'));
await mkdir(temp,{recursive:true});
await mkdir(out,{recursive:true});
process.env.TEMP=process.env.TMP=process.env.TMPDIR=temp;
const {nodes}=JSON.parse(await readFile(path.join(root,'web','replay.json'),'utf8'));
const {trace,evaluations}=JSON.parse(await readFile(path.join(root,'web','investigation.json'),'utf8'));
const server=preview(0,true);
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;

function inspectLayout(){
  const problems=[];
  const proof=document.querySelector('#proof[open]');
  const bounds=(el)=>el.getBoundingClientRect();
  const text=selector=>document.querySelector(selector)?.innerText.trim();
  for(const el of document.querySelectorAll('html,body,#proof[open],#proof[open] article,#proof[open] pre')){
    if(el.scrollWidth>el.clientWidth+1)problems.push(el.tagName+' horizontal overflow');
  }
  const targets=proof?'#proof nav button,#proof select,#proof article,#proof pre':
    'header button,.wordmark,#eyebrow,h1,#detail strong,#phase,#guide button,#tags span,footer';
  for(const el of document.querySelectorAll(targets)){
    const b=bounds(el);
    if(!b.width || !b.height)continue;
    const label=el.id||el.textContent.slice(0,35);
    if(b.left< -1 || b.right>innerWidth+1 || (!proof && (b.top< -1 || b.bottom>innerHeight+1)))
      problems.push(label+' outside viewport');
    if(el.matches('#tags span')){
      const world=bounds(document.querySelector('#world'));
      if(b.left<world.left-1 || b.right>world.right+1 || b.top<world.top-1 || b.bottom>world.bottom+1)
        problems.push(label+' clipped by scene');
    }
  }
  const tags=[...document.querySelectorAll('#tags span')].filter(el=>
    el.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(el=>el.innerText.trim());
  return {title:text('h1'),detail:text('#detail'),phase:text('#phase'),tags,problems};
}

async function exercise(result){
  const {name,mobile,reduced,fallback,viewport,errors}=result;
  const profile=await mkdtemp(path.join(temp,'mission8-qa-'));
  const context=await chromium.launchPersistentContext(profile,{
    executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless:true,viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,
    reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block',downloadsPath:profile,
    args:['--no-first-run','--disable-background-networking','--disable-component-update',
      '--disable-sync','--disable-extensions','--disable-breakpad','--disable-crash-reporter',
      '--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disk-cache-dir='+path.join(profile,'cache'),...(fallback?['--disable-webgl']:[])]
  });
  try{
    const page=context.pages()[0]||await context.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('response',r=>{
      if(r.status()>=400)errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname);
    });
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===origin && ['GET','HEAD'].includes(req.method())){
        result.requests.push(url.pathname);
        return route.continue();
      }
      errors.push('Rejected non-preview request');
      return route.abort();
    });
    await context.routeWebSocket('**/*',socket=>{
      errors.push('Unexpected WebSocket');
      return socket.close();
    });
    const press=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
    const waitStep=i=>page.waitForFunction(i=>document.body.dataset.step===String(i),i);
    async function capture(label){
      const layout=await page.evaluate(inspectLayout);
      errors.push(...layout.problems.map(p=>label+': '+p));
      await page.screenshot({type:'jpeg',quality:95,path:path.join(out,name+'-'+label+'.jpg')});
      if(label.startsWith('step-'))assert.equal(await page.getAttribute('body','data-step'),label.slice(5));
      return layout;
    }
    await page.goto(origin);
    assert.equal(page.url(),origin+'/?present=1');
    await waitStep(0);
    await page.evaluate(()=>document.fonts.ready);
    assert.ok(result.requests.includes('/space-grotesk.woff2'),'local typeface not requested');
    assert.equal(await page.evaluate(()=>document.body.classList.contains('flat')),fallback);
    assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),reduced);
    // Once local assets have loaded, even the loopback server is unavailable to this context.
    await context.setOffline(true);
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    await press('#next');
    for(let i=0;i<10;i++){
      if(i>0){
        if(mobile)await press('#next');
        else await page.keyboard.press(i%2?'Space':'ArrowRight');
      }
      await waitStep(i);
      await delay(i===3||i===6?1000:250);
      const step=await capture('step-'+i);
      result.steps.push(step);
      assert.deepEqual(step.tags,[0,1,2,8,9].includes(i)?['Nginx','web1 + web2','Redis']:nodes.map(n=>n.name),'service labels at step '+i);
      assert.ok(step.title && step.phase,'missing chapter text');
      if(i===1){
        let offset=0;
        for(const {name} of trace.spans){
          const start=step.detail.indexOf(name,offset);
          assert.ok(start>=0,'missing or unordered trace span '+name);
          offset=start+name.length;
        }
      }
      if(i===4 || i===7){
        if(i===4){
          assert.match(step.detail,/200\s*OK/i);
          assert.match(step.detail,/timeout\s*3503\s*ms/i);
        }else assert.match(step.detail,/404\s*Empty/i);
        if(!mobile){
          // Longer than the eight-second film cue. A presenter must advance manually.
          await delay(8300);
          assert.equal(await page.getAttribute('body','data-step'),String(i),'reveal advanced unaided');
          result.pauses.push(i);
        }
      }
      if(i===5)assert.match(step.title,/block/i);
      if(i===6 && !reduced){
        const readTime=async()=>parseFloat(await page.locator('#detail strong').innerText());
        const initial=await readTime();
        await delay(350);
        result.reverseSeconds=[initial,await readTime()];
        assert.ok(initial>result.reverseSeconds[1],'request clock did not reverse');
      }
    }
    assert.equal(new Set(result.steps.map(s=>s.title)).size,10);
    await press('#open');
    const proof=page.locator('#proof');
    await proof.waitFor({state:'visible'});
    await capture('evidence');
    await proof.locator('summary').first().click();
    await proof.locator('pre').first().scrollIntoViewIfNeeded();
    await capture('sources');
    const headings=proof.locator('h3');
    for(const [i,label] of ['trace','evaluations'].entries()){
      await headings.nth(i).evaluate(el=>el.scrollIntoView({block:'start'}));
      await capture(label);
    }
    assert.deepEqual(await proof.locator('.result').allTextContents(),
      evaluations.map(e=>e.scenario+' · '+e.expected+' · '+e.score));
    await proof.locator('summary').last().click();
    const ids=await proof.locator('pre').last().textContent();
    for(const id of [trace.id,...evaluations.map(e=>e.id)])assert.ok(ids.includes(id));
    await capture('ids');
    await page.keyboard.press('Escape');
    await proof.waitFor({state:'hidden'});
    await page.keyboard.press('ArrowLeft');
    await waitStep(8);
    await page.keyboard.press('r');
    await waitStep(0);
    await press('#present');
    await page.waitForFunction(()=>!document.body.hasAttribute('data-step'));
    await page.locator('#execute').waitFor({state:'visible'});
    result.returnedToFreePlay=true;
  }finally{await context.close()}
}

console.log(out);
try{
  for(const [name,mobile,reduced,fallback] of [
    ['desktop',false,false,false],['mobile',true,false,false],['mobile-reduced-2d',true,true,true]
  ]){
    const viewport=mobile?{width:390,height:844}:{width:1920,height:1080};
    const result={name,mobile,reduced,fallback,viewport,errors:[],requests:[],steps:[],pauses:[]};
    try{await exercise(result)}catch(e){result.errors.push(String(e.stack||e))}
    if(result.errors.length)process.exitCode=1;
    console.log(JSON.stringify({name,steps:result.steps.length,pauses:result.pauses,errors:result.errors}));
    await writeFile(path.join(out,name+'.json'),JSON.stringify(result,null,2),{flag:'wx'});
  }
}finally{server.close()}
