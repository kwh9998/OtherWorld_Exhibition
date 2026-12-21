async(page)=>{
 const context=await page.context().browser().newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1.5});
 try{
  await context.addInitScript(()=>{
   window.__loadingTasks=[];window.__loadingStages=[];window.__loadingBeats=[];
   new PerformanceObserver(l=>window.__loadingTasks.push(...l.getEntries().map(e=>({start:e.startTime,ms:e.duration})))).observe({type:'longtask',buffered:true});
   let last='',previous=performance.now();
   setInterval(()=>{const now=performance.now();window.__loadingBeats.push({start:previous,ms:now-previous});previous=now;},50);
   new MutationObserver(()=>{const meter=document.querySelector('.startup-meter'),v=document.querySelector('#viewport');
    const percent=Number(meter?.getAttribute('aria-valuenow')),ready=v?.dataset.ready,key=percent+'|'+ready;
    if(key!==last){last=key;window.__loadingStages.push({start:performance.now(),percent,ready});}
   }).observe(document,{subtree:true,attributes:true});
  });
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.bringToFront();
  const cdp=await context.newCDPSession(p);await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  await p.goto('https://kwh9998.github.io/OtherWorld_Exhibition/?quality=auto&responsive-startup=1');
  await p.waitForFunction(()=>document.querySelector('#viewport')?.dataset.ready==='true',null,{timeout:180000});
  const result=await p.evaluate(()=>{
   const stages=window.__loadingStages,start=stages.find(s=>s.percent>=98)?.start??0,end=stages.find(s=>s.ready==='true')?.start??performance.now();
   const finalTasks=window.__loadingTasks.filter(e=>e.start>=start&&e.start<end);
   return {cpuSlowdown:4,readyMs:end,finalPreparationMs:end-start,
    longestFinalTaskMs:Math.max(0,...finalTasks.map(e=>e.ms)),
    longestFinalHeartbeatGapMs:Math.max(0,...window.__loadingBeats.filter(e=>e.start>=start&&e.start<end).map(e=>e.ms)),
    graphics:JSON.parse(document.querySelector('#viewport').dataset.graphicsPreparation),quality:document.querySelector('#viewport').dataset.quality};
  });
  if(errors.length||result.graphics.coldPrograms.length||result.longestFinalTaskMs>1500||result.longestFinalHeartbeatGapMs>2000)throw Error(JSON.stringify({result,errors}));
  return {...result,errors};
 }finally{await context.close();}
}
