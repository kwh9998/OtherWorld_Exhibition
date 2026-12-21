async (page) => {
  // Run with the Playwright browser tool against the built public preview.
  const browser = page.context().browser(), results = [];
  const url = 'http://127.0.0.1:4174/OtherWorld_Exhibition/?view=water&quality=low';
  const distance = (a,b) => Math.hypot(a[0]-b[0],a[2]-b[2]);
  const assert = (ok,message) => { if(!ok) throw Error(message); };
  for (const viewport of [{width:390,height:844},{width:844,height:390}]) {
    const context = await browser.newContext({viewport,isMobile:true,hasTouch:true});
    try {
      const p = await context.newPage(), errors=[];
      p.on('pageerror',e=>errors.push(String(e)));
      await p.goto(url); await p.bringToFront();
      await p.getByRole('button',{name:'Enter the exhibition',exact:true}).tap({timeout:120000});
      await p.getByRole('button',{name:'Close navigation guide'}).tap();
      await p.waitForTimeout(500);
      const cdp=await context.newCDPSession(p);
      const point=(id,x,y)=>({id,x,y,radiusX:8,radiusY:8,force:1});
      const left=point(1,viewport.width*.22,viewport.height*.75);
      const walking={...left,y:left.y-65};
      const right=point(2,viewport.width*.78,viewport.height*.65);
      const looking={...right,x:right.x-40,y:right.y-15};
      const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      const eye=()=>p.evaluate(()=>JSON.parse(document.querySelector('#viewport').dataset.cameraPosition));
      const stick=()=>p.locator('.mobile-thumb-stick').isVisible();
      const start=await eye();
      await send('touchStart',[right]); await send('touchMove',[looking]);
      await send('touchStart',[looking,left]); await send('touchMove',[looking,walking]);
      await p.waitForTimeout(900); const moved=await eye();
      assert(distance(start,moved)>.5,'Second thumb did not walk while the first thumb looked.');
      await send('touchEnd',[looking]); await p.waitForTimeout(600); const continued=await eye();
      assert(await stick(),'Releasing the look thumb canceled the walking thumb.');
      assert(distance(moved,continued)>.3,'Held movement stopped after the look thumb lifted.');
      await send('touchEnd',[]); await p.waitForTimeout(400); const stopped=await eye();
      await p.waitForTimeout(600);
      assert(!await stick()&&distance(stopped,await eye())<.04,'Walking did not stop on release.');
      await send('touchStart',[left]); await send('touchMove',[walking]);
      await send('touchCancel',[]); await p.waitForTimeout(300);
      assert(!await stick(),'Canceled gesture left the joystick active.');
      await send('touchStart',[left]); await send('touchMove',[walking]);
      await p.evaluate(()=>window.dispatchEvent(new Event('orientationchange')));
      assert(!await stick(),'Orientation change did not reset movement.');
      await send('touchCancel',[]);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile controls overflow the viewport.');
      assert(errors.length===0,errors.join('\n'));
      results.push({viewport,heldWalk:distance(start,moved),afterLookReleased:distance(moved,continued),errors});
    } finally { await context.close(); }
  }
  const context=await browser.newContext({viewport:{width:1280,height:800}});
  try {
    const p=await context.newPage(); await p.goto(url); await p.bringToFront();
    await p.getByRole('button',{name:'Enter the exhibition',exact:true}).click({timeout:120000});
    const help=await p.locator('.navigation-guide-panel').innerText();
    assert(help.includes('WASD or arrow keys'),'Desktop help was changed.');
    await p.getByRole('button',{name:'Close navigation guide'}).click();
    assert(await p.locator('.mobile-walk-controls').count()===0,'Touch controls appeared on desktop.');
    const eye=()=>p.evaluate(()=>JSON.parse(document.querySelector('#viewport').dataset.cameraPosition));
    const start=await eye(); await p.keyboard.down('w'); await p.waitForTimeout(800); await p.keyboard.up('w');
    assert(distance(start,await eye())>.5,'Desktop WASD movement failed.');
    results.push({desktop:'WASD and original help preserved'});
  } finally {await context.close();}
  return results;
}
