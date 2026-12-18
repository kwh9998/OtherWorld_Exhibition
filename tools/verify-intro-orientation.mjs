const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
import fs from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome',headless:true});
const results={};
try{
 for(const [label,url] of [['before','http://127.0.0.1:4176/'],['after','http://127.0.0.1:5173/']]){
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'}),page=await context.newPage(),errors=[],bad=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)bad.push(r.url());});
  await page.addInitScript(()=>sessionStorage.setItem('otherworld.navigation-guide.v1','seen'));
  await page.goto(url+'?quality=medium',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('.welcome-enter')?.disabled===false,null,{timeout:120000});
  await page.getByRole('button',{name:'Enter the exhibition',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#viewport').dataset.openingState==='exploring',null,{timeout:10000});
  await page.waitForTimeout(800);
  await page.screenshot({path:`artifacts/intro-orientation-${label}.png`});
  if(label==='after'){
   results.runtime=await page.evaluate(async()=>{
    const n=window.__exhibitionNavigation;
    const banners=n.content.children.filter(o=>o.name.startsWith('Hanging cloth -'));
    const textures=[];for(const b of banners)b.traverse(o=>{if(o.isMesh)textures.push({name:b.name,flipY:o.material.map?.flipY,url:o.material.map?.image?.src});});
    const {Box3,Vector3}=await import('/node_modules/.vite/deps/three.js');
    return{intro:n.architecture.userData.localIntro,textures,slab:new Box3().setFromObject(n.architecture.getObjectByName('Upper gallery floor')).getSize(new Vector3()).toArray(),camera:n.camera.position.toArray()};
   });
   // Save a matching loading preview of the corrected scene, with interface hidden.
   await page.screenshot({path:'private/local-intro/entrance-preview.jpg',type:'jpeg',quality:92,style:'body *{visibility:hidden!important} #viewport canvas{visibility:visible!important}'});
  }
  await page.selectOption('.view-selector','turntable');await page.waitForTimeout(800);await page.screenshot({path:`artifacts/intro-orientation-self-${label}.png`});
  results[label]={errors,bad};if(errors.length||bad.length)throw Error(JSON.stringify(results));
  await context.close();console.log(label+' scene checked');
 }
 if(results.runtime.textures.some(t=>t.flipY!==false))throw Error('A forest fabric still flips the image.');
 await fs.writeFile('artifacts/intro-orientation-validation.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
