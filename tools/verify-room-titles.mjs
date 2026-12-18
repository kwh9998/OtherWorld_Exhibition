import fs from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[],results=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.addInitScript(()=>sessionStorage.setItem('otherworld.navigation-guide.v1','seen'));
 await page.goto('http://127.0.0.1:5173/?quality=medium',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('.welcome-enter')?.disabled===false,null,{timeout:120000});
 await page.getByRole('button',{name:'Enter the exhibition',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#viewport').dataset.openingState==='exploring');
 for(const [view,id,title] of [['player','intro','Intro'],['turntable','self','Self'],['plants','individuality','Individuality'],['projection','relationship','Relationship'],['water','ecosystem','Ecosystem']]){
  if(view!=='player')await page.selectOption('.view-selector',view);
  await page.waitForFunction(id=>document.querySelector('#viewport').dataset.chapter===id,id,{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('.chapter-arrival').dataset.phase==='holding');
  const state=await page.locator('.chapter-arrival').evaluate(el=>{
   const r=el.getBoundingClientRect(),s=getComputedStyle(el),copy=el.querySelector('.chapter-arrival-copy');
   return{title:el.querySelector('h2').textContent,cx:r.x+r.width/2,cy:r.y+r.height/2,pointer:s.pointerEvents,filter:getComputedStyle(copy).filter,opacity:getComputedStyle(copy).opacity,background:s.backgroundColor};
  });
  if(state.title!==title||Math.abs(state.cx-720)>2||Math.abs(state.cy-450)>2||state.pointer!=='none'||!state.filter.includes('room-title-mist')||Number(state.opacity)<.99)throw Error(JSON.stringify(state));
  await page.screenshot({path:`artifacts/room-title-${id}.png`});
  await page.waitForFunction(()=>document.querySelector('.chapter-arrival').dataset.phase==='dissolving');
  if(id==='intro'){await page.waitForTimeout(800);await page.screenshot({path:'artifacts/room-title-dissolve.png'});}
  await page.waitForFunction(()=>document.querySelector('.chapter-arrival').hidden);
  await page.getByRole('button',{name:'Design Insights',exact:true}).click();
  if(await page.locator('#design-insights-title').textContent()!==title)throw Error('Incorrect insights chapter');
  await page.getByRole('button',{name:'Close Design Insights',exact:true}).click();
  results.push({id,...state,exited:true,insights:true});
 }
 // A return visit must replay, even when the session already marked a room visited.
 await page.selectOption('.view-selector','turntable');
 await page.waitForFunction(()=>document.querySelector('#viewport').dataset.chapter==='self'&&!document.querySelector('.chapter-arrival').hidden);
 await page.selectOption('.view-selector','plants');
 await page.waitForFunction(()=>document.querySelector('#viewport').dataset.chapter==='individuality');
 await page.waitForFunction(()=>document.querySelector('.chapter-arrival').dataset.phase==='holding');
 if(await page.locator('.chapter-arrival h2').textContent()!=='Individuality')throw Error('Stale title after rapid room change');
 await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:390,height:844});
 await page.selectOption('.view-selector','player');
 await page.waitForFunction(()=>document.querySelector('#viewport').dataset.chapter==='intro'&&document.querySelector('.chapter-arrival').dataset.phase==='holding');
 const mobile=await page.locator('.chapter-arrival').boundingBox();
 if(!mobile||Math.abs(mobile.x+mobile.width/2-195)>2||Math.abs(mobile.y+mobile.height/2-422)>2||mobile.x<0||mobile.x+mobile.width>390)throw Error('Mobile title not centered');
 if(await page.locator('.chapter-arrival-copy').evaluate(el=>getComputedStyle(el).filter)!=='none')throw Error('Reduced motion still uses distortion');
 await page.screenshot({path:'artifacts/room-title-mobile-reduced.png'});
 await page.waitForFunction(()=>document.querySelector('.chapter-arrival').hidden);
 if(errors.length)throw Error(JSON.stringify(errors));
 await fs.writeFile('artifacts/room-title-validation.json',JSON.stringify({results,reentry:true,rapidTransition:true,mobile,reducedMotion:true,errors},null,2));
 console.log('All five centered titles, mist reveal/exit, reentry, rapid transitions, Insights and mobile reduced motion passed.');
}finally{await browser.close();}
