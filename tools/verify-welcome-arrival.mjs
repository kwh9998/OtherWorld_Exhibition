// Uses the existing Playwright installation without adding project dependencies.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
import fs from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome',headless:true});
const results={};
try{
 for(const mode of ['standard','reduced','fallback']){
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:mode==='reduced'?'reduce':'no-preference'});
  const page=await context.newPage(),errors=[],bad=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)bad.push({url:r.url(),status:r.status()});});
  await page.addInitScript(fallback=>{
   if(fallback)Object.defineProperty(window,'SVGFEComponentTransferElement',{value:undefined,configurable:true});
   window.arrivalSamples=[];
   let last=0;
   const sample=t=>{
    const root=document.querySelector('.welcome-screen');
    if(root&&t-last>60){last=t;window.arrivalSamples.push({t,arriving:root.dataset.arriving==='true',title:Number(getComputedStyle(root.querySelector('.welcome-title')).opacity),copy:Number(getComputedStyle(root.querySelector('.welcome-description')).opacity),threshold:root.querySelector('feFuncA')?.getAttribute('intercept'),inert:document.querySelector('#app').inert});}
    if(document.querySelector('#viewport')?.dataset.openingState!=='exploring')requestAnimationFrame(sample);
   };requestAnimationFrame(sample);
  },mode==='fallback');
  await page.route('**/assets/index-*.js',async route=>{await new Promise(r=>setTimeout(r,700));await route.continue();});
  await page.goto('http://127.0.0.1:4176/',{waitUntil:'domcontentloaded'});
  const loading=await page.locator('.startup-image').evaluate(e=>getComputedStyle(e).filter);
  if(loading!=='blur(20px)')throw Error('Loading image was not blurred.');
  if(mode==='standard')await page.screenshot({path:'artifacts/arrival-loading.png'});
  await page.waitForFunction(()=>document.querySelector('.welcome-screen')?.dataset.arriving==='true',null,{timeout:120000});
  const early=await page.evaluate(()=>({title:Number(getComputedStyle(document.querySelector('.welcome-title')).opacity),disabled:document.querySelector('.welcome-enter').disabled,position:document.querySelector('#viewport').dataset.cameraPosition}));
  if(mode==='standard'){
   await page.waitForTimeout(800);await page.screenshot({path:'artifacts/arrival-midpoint.png'});
  }
  await page.waitForFunction(()=>document.querySelector('.welcome-enter')?.disabled===false,null,{timeout:10000});
  const arrived=await page.evaluate(()=>({title:Number(getComputedStyle(document.querySelector('.welcome-title')).opacity),copy:Number(getComputedStyle(document.querySelector('.welcome-description')).opacity),position:document.querySelector('#viewport').dataset.cameraPosition,samples:window.arrivalSamples,blur:getComputedStyle(document.querySelector('#viewport canvas')).filter,hasMist:!!document.querySelector('#welcome-mist')}));
  if(early.position!==arrived.position||arrived.title!==1||arrived.copy!==1||!arrived.samples.some(s=>s.title>0&&s.title<1)||arrived.samples.some(s=>!s.inert))throw Error('Arrival state or camera validation failed.');
  if(mode==='standard')await page.screenshot({path:'artifacts/arrival-welcome.png'});
  await page.getByRole('button',{name:'Enter the exhibition',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#viewport').dataset.openingState==='exploring',null,{timeout:10000});
  await page.waitForTimeout(300);
  const final=await page.evaluate(()=>({overlay:!!document.querySelector('.welcome-screen'),filter:getComputedStyle(document.querySelector('#viewport canvas')).filter,inert:document.querySelector('#app').inert,chapter:document.querySelector('#viewport').dataset.chapter,errors:[]}));
  if(final.overlay||final.filter!=='none'||final.inert||errors.length||bad.length)throw Error(JSON.stringify({final,errors,bad}));
  results[mode]={loading,early,arrived,final,errors,bad};await context.close();
 }
 await fs.writeFile('artifacts/welcome-arrival-validation.json',JSON.stringify(results,null,2));
 console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([mode,r])=>[mode,{loadingBlur:r.loading,samples:r.arrived.samples.length,revealComplete:r.arrived.title===1&&r.arrived.copy===1,cameraStationary:r.early.position===r.arrived.position,hasMist:r.arrived.hasMist,final:r.final,errors:r.errors,bad:r.bad}]))));
}finally{await browser.close();}
