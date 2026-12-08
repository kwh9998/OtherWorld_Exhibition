async(page)=>{
 const results={};
 for(const mode of ['local','public']){
  const ctx=await page.context().browser().newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage(),errors=[],bad=[],mp3=[];
  const base=mode==='local'?'http://127.0.0.1:4176/':'http://127.0.0.1:4174/OtherWorld_Exhibition/';
  p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)bad.push(r.url());});p.on('request',r=>{if(/\.mp3(?:[?#]|$)/i.test(r.url()))mp3.push(r.url());});
  await p.addInitScript(()=>{window.__startupValues=[];new MutationObserver(()=>{const meter=document.querySelector('.startup-meter');if(meter){const value=Number(meter.getAttribute('aria-valuenow'));if(window.__startupValues.at(-1)?.value!==value)window.__startupValues.push({value,loaded:document.querySelector('#viewport')?.dataset.modelState==='loaded'});}}).observe(document,{subtree:true,attributes:true,attributeFilter:['aria-valuenow']});});
  try{
   // Demonstrate the preview exists even before application JavaScript arrives.
   await p.route('**/assets/index-*.js',async r=>{await new Promise(ok=>setTimeout(ok,2000));await r.continue();});
   await p.goto(base,{waitUntil:'commit'});
   await p.waitForFunction(()=>document.querySelector('.startup-image')?.complete&&document.querySelector('.startup-image').naturalWidth>0);
   const early=await p.evaluate(()=>({progress:document.querySelector('.startup-percent').textContent,blocked:document.querySelector('#app').inert,buttonHidden:document.querySelector('.startup-enter').hidden}));
   await p.screenshot({path:`E:/Unreal Projects/Web_Exhibition/artifacts/startup-${mode}-loading.png`});
   await p.waitForFunction(()=>document.querySelector('#startup-screen').dataset.state==='ready',{}, {timeout:180000});
   const before=await p.locator('#viewport').getAttribute('data-camera-position');
   await p.keyboard.down('w');await p.waitForTimeout(300);await p.keyboard.up('w');
   const after=await p.locator('#viewport').getAttribute('data-camera-position');
   const ready=await p.evaluate(()=>({progress:document.querySelector('.startup-percent').textContent,blocked:document.querySelector('#app').inert,visible:!document.querySelector('.startup-enter').hidden,values:window.__startupValues}));
   await p.screenshot({path:`E:/Unreal Projects/Web_Exhibition/artifacts/startup-${mode}-ready.png`});
   await p.getByRole('button',{name:'Enter exhibition',exact:true}).click();
   const entered=await p.evaluate(()=>({hidden:document.querySelector('#startup-screen').hidden,blocked:document.querySelector('#app').inert}));
   await p.selectOption('.view-selector','turntable');
   await p.locator('.exhibit-list button').evaluateAll(bs=>bs.find(b=>b.textContent.includes('Maple')).click());
   if(mode==='local'){
    await p.getByRole('button',{name:'Play audio',exact:true}).click();
    await p.waitForFunction(()=>{const a=document.querySelector('.tree-narration audio');return a&&!a.paused&&a.currentTime>.1;});
   }else{
    await ctx.route('https://traubeck.bandcamp.com/**',r=>r.fulfill({contentType:'text/html',body:'<title>Bandcamp destination test</title>'}));
    const opened=p.waitForEvent('popup');await p.getByRole('button',{name:'Play audio',exact:true}).click();const popup=await opened;await popup.waitForLoadState('domcontentloaded');if(popup.url()!=='https://traubeck.bandcamp.com/album/years')throw Error('Wrong Bandcamp URL');await popup.close();
   }
   if(!early.blocked||!early.buttonHidden||ready.progress!=='100%'||before!==after||!entered.hidden||entered.blocked||ready.values.some((v,i,a)=>v.value===100&&!v.loaded||i>0&&v.value<a[i-1].value)||errors.length||bad.length||mode==='public'&&mp3.length)throw Error(JSON.stringify({early,ready,before,after,entered,errors,bad,mp3}));
   results[mode]={early,ready,entered,keyboardBlocked:before===after,errors,bad,mp3};
  }finally{await ctx.close();}
 }
 return results;
}
