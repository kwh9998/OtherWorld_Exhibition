async(page)=>{
 const context=await page.context().browser().newContext({viewport:{width:1440,height:900}});
 try{
  await context.addInitScript(()=>{
   performance.setResourceTimingBufferSize(5000);
   sessionStorage.setItem('otherworld.navigation-guide.v1','seen');
   window.__budgetReady=0;window.__budgetVideos=[];
   const create=document.createElement.bind(document);
   document.createElement=function(name,...args){const el=create(name,...args);if(String(name).toLowerCase()==='video')window.__budgetVideos.push(el);return el;};
   new MutationObserver(()=>{if(!window.__budgetReady&&document.querySelector('#viewport')?.dataset.ready==='true')window.__budgetReady=performance.now();}).observe(document,{subtree:true,attributes:true});
  });
  const p=await context.newPage(),errors=[],bad=[];
  await p.bringToFront();
  p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)bad.push(r.url());});
  const cdp=await context.newCDPSession(p);await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
  await p.goto('https://kwh9998.github.io/OtherWorld_Exhibition/?quality=medium&optimized-budget=20261221');
  await p.waitForFunction(()=>document.querySelector('#viewport')?.dataset.ready==='true',null,{timeout:120000});
  const measure=()=>p.evaluate(()=>{
   const resources=performance.getEntriesByType('resource');
   return {bytes:resources.reduce((s,r)=>s+r.transferSize,0)+performance.getEntriesByType('navigation')[0].transferSize,
    requests:resources.length,readyMs:window.__budgetReady,
    collision:JSON.parse(document.querySelector('#viewport').dataset.collisionTimings??'{}'),
    graphics:JSON.parse(document.querySelector('#viewport').dataset.graphicsPreparation??'{}'),
    waterReflection:document.querySelector('#viewport').dataset.waterReflection,
    media:resources.filter(r=>/\.(mp4|mp3)(?:[?#]|$)/.test(r.name)).map(r=>r.name)};
  });
  const startup=await measure();await p.waitForTimeout(2500);const idle=await measure();
  if(startup.bytes>15000000)throw Error(`Startup exceeds 15 MB: ${JSON.stringify(startup)}`);
  if(startup.graphics.coldPrograms?.length)throw Error(`Final view compiled unprepared shaders: ${JSON.stringify(startup.graphics)}`);
  if(idle.bytes!==startup.bytes||startup.media.length)throw Error(`Unexpected startup downloads: ${JSON.stringify({startup,idle})}`);
  await p.getByRole('button',{name:'Enter the exhibition',exact:true}).click();
  await p.waitForFunction(()=>document.querySelector('#viewport')?.dataset.openingState==='exploring');
  await p.screenshot({path:'E:/Unreal Projects/Web_Exhibition/artifacts/optimized-public-intro.png'});
  await p.selectOption('.view-selector','plants');
  await p.waitForFunction(()=>document.querySelector('#viewport')?.dataset.individualityDetails==='loaded',null,{timeout:90000});
  await p.selectOption('.view-selector','projection');
  await p.waitForFunction(()=>document.querySelector('#viewport')?.dataset.relationshipDetails==='loaded',null,{timeout:90000});
  await p.waitForFunction(()=>window.__budgetVideos.some(v=>v.currentSrc.includes('kling_20261208')&&!v.paused&&v.readyState>=2),null,{timeout:60000});
  const video=await p.evaluate(()=>{const v=window.__budgetVideos.find(v=>v.currentSrc.includes('kling_20261208'));return {url:v.currentSrc,playing:!v.paused,time:v.currentTime};});
  await p.selectOption('.view-selector','water');
  await p.waitForFunction(()=>document.querySelector('#viewport')?.dataset.waterReflection==='ready',null,{timeout:60000});
  if(errors.length||bad.length)throw Error(JSON.stringify({errors,bad}));
  return {startup,idle,within20Seconds:startup.readyMs<=20000,relationshipDetails:'loaded',waterReflection:'ready',video,errors,bad};
 }finally{await context.close();}
}
