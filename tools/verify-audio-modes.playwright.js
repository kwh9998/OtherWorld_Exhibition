async (page) => {
  const browser=page.context().browser(),results={};
  const describe=button=>button.evaluate(b=>{
    const box=b.getBoundingClientRect(),s=getComputedStyle(b);
    return {label:b.textContent,box:{x:box.x,y:box.y,width:box.width,height:box.height},font:s.font,padding:s.padding,border:s.border,borderRadius:s.borderRadius,background:s.background,color:s.color,icon:getComputedStyle(b,'::before').content};
  });
  for(const mode of ['local','public']){
    const context=await browser.newContext({viewport:{width:1440,height:900}}),test=await context.newPage();
    const errors=[],requests=[],httpErrors=[];
    test.on('pageerror',e=>errors.push(String(e)));
    test.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    test.on('request',r=>requests.push(r.url()));
    test.on('response',r=>{if(r.status()>=400)httpErrors.push({url:r.url(),status:r.status()});});
    await test.addInitScript(()=>{
      performance.setResourceTimingBufferSize(10000);window.__modeMedia=[];
      const create=document.createElement.bind(document);
      document.createElement=function(...args){const element=create(...args);if(['audio','video'].includes(args[0]))window.__modeMedia.push(element);return element;};
    });
    if(mode==='public')await context.route('https://traubeck.bandcamp.com/**',route=>route.fulfill({contentType:'text/html',body:'<title>Bandcamp destination test</title>'}));
    const origin=mode==='local'?'http://127.0.0.1:4176/':'http://127.0.0.1:4180/OtherWorld_Exhibition/';
    try{
      await test.goto(origin+'?mode=orbit&view=turntable&quality=high');
      await test.waitForFunction(()=>document.querySelector('#viewport')?.dataset.modelState==='loaded',{}, {timeout:120000});
      const startup=await test.evaluate(()=>({requests:performance.getEntriesByType('resource').length,bytes:performance.getEntriesByType('resource').reduce((s,r)=>s+r.transferSize,performance.getEntriesByType('navigation')[0].transferSize),readyMs:performance.now(),audioElements:window.__modeMedia.filter(v=>v.tagName==='AUDIO').length}));
      await test.getByRole('button',{name:'Enter exhibition',exact:true}).click();
      await test.mouse.click(611.61,388.12);
      await test.waitForFunction(()=>document.querySelector('#viewport').dataset.exhibitPanel==='open');
      const button=await describe(test.getByRole('button',{name:'Play audio',exact:true}));
      const controls=await test.evaluate(()=>({progress:getComputedStyle(document.querySelector('.narration-progress')).visibility,seek:getComputedStyle(document.querySelector('.tree-narration input')).visibility,stopDisabled:document.querySelector('.narration-stop').disabled,information:document.querySelector('.tree-info').textContent.split('Play audio')[0]}));
      await test.screenshot({path:`E:/Unreal Projects/Web_Exhibition/artifacts/audio-mode-${mode}.png`});
      const records=await test.locator('.exhibit-list button').evaluateAll(bs=>bs.filter(b=>b.textContent.includes('Study')||b.textContent==='Turntable study').map(b=>({id:b.dataset.exhibitId,label:b.textContent})));
      const checks=[],played=new Set();
      for(const record of records){
        await test.locator('.exhibit-list button').evaluateAll((bs,id)=>bs.find(b=>b.dataset.exhibitId===id).click(),record.id);
        if(mode==='local'){
          const src=await test.locator('.tree-narration audio').getAttribute('src');
          if(!played.has(src)){
            played.add(src);await test.getByRole('button',{name:'Play audio',exact:true}).click();
            await test.waitForFunction(()=>{const a=document.querySelector('.tree-narration audio');return !a.paused&&a.currentTime>.1;});
            checks.push(await test.locator('.tree-narration audio').evaluate(a=>({src:a.currentSrc,time:a.currentTime,paused:a.paused,error:a.error?.message})));
          }
        }else{
          const opened=test.waitForEvent('popup');await test.getByRole('button',{name:'Play audio',exact:true}).click();
          const popup=await opened;await popup.waitForLoadState('domcontentloaded');
          const check={id:record.id,url:popup.url(),opener:await popup.evaluate(()=>window.opener===null)};checks.push(check);await popup.close();
          if(check.url!=='https://traubeck.bandcamp.com/album/years'||!check.opener)throw new Error('Wrong external URL or unsafe opener');
        }
        await test.keyboard.press('Escape');
      }
      const audioRequests=requests.filter(url=>/\.mp3(?:[?#]|$)/i.test(url));
      const audioElements=await test.evaluate(()=>window.__modeMedia.filter(v=>v.tagName==='AUDIO').length);
      if(mode==='public'&&(audioRequests.length||audioElements))throw new Error('Public mode created or requested local audio.');
      if(mode==='local'&&played.size!==7)throw new Error('Not all seven original tracks played.');
      if(errors.length||httpErrors.length)throw new Error(JSON.stringify({errors,httpErrors}));
      results[mode]={startup,button,controls,records:records.length,checks,audioRequests,audioElements,errors,httpErrors};
    }finally{await context.close();}
  }
  results.sameButtonDesign=JSON.stringify(results.local.button)===JSON.stringify(results.public.button);
  if(!results.sameButtonDesign)throw new Error('Play button design/position differs between modes: '+JSON.stringify({local:results.local.button,public:results.public.button}));
  return results;
}
