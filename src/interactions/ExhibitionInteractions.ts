import { RingInspection } from './RingInspection';
import { TreeNarration } from './TreeNarration';
import { LOCAL_AUDIO } from '../assets/audioPolicy';
import { TreePreview } from './TreePreview';
import { PlantScreenVideo } from '../media/PlantScreenVideo';
import { appendTreeFacts, type TreeRecord } from './TreeRecord';
import { Box3, Group, Mesh, Object3D, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import type { WallProjection } from '../media/WallProjection';

interface Exhibit {id:string;title:string;type:'ring'|'plant'|'turntable'|'fabric'|'projection'|'water'|'link';href?:string;description:string;object:Object3D;view:string;originalScale:Vector3;originalPosition:Vector3;bottom:number;growth:number;targetGrowth:number}

/** Browser interactions are independent of the original Unreal assets and gameplay. */
export class ExhibitionInteractions {
 readonly exhibits:Exhibit[]=[];
 hoveredTree?:Object3D;
 elapsed=0;
 private shadowTime=0;
 private readonly shadowChanges=new Set<Object3D>();
 private paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
 private spinning=true;
 private readonly ringInspection=new RingInspection();
 private readonly narration=new TreeNarration();
 private readonly preview=new TreePreview();
 private readonly plantScreen:PlantScreenVideo;
 private heldPlant?:{pointer:number;exhibit:Exhibit};
 private suppressPlantClick=false;
 private readonly defaultHint='Hold a pedestal plant to play its video | Click a tree ring to read its story';
 private hoverPosition?:Vector2;
 private dragging=false;
 private hoverTime=0;
 private lastTime=0;
 private selected?:Exhibit;
 get selectedObject():Object3D|undefined{return this.selected?.object;}
 private readonly toolbar=document.createElement('div');
 private readonly panel=document.createElement('section');
 private readonly backdrop=document.createElement('div');
 private readonly closeButton=document.createElement('button');
 private openedWhileWalking=false;
 private readonly list=document.createElement('div');
 private readonly detail=document.createElement('div');
 private detailContent:HTMLElement=this.detail;
 private readonly motion=document.createElement('button');
 private readonly hint=document.createElement('p');
 private readonly raycaster=new Raycaster();
 private down?:{x:number;y:number;locked:boolean};
 private readonly spinPivot=new Group();
 private readonly targets=new Set<Object3D>();
 private focusBefore?:HTMLElement;

 constructor(private readonly camera:PerspectiveCamera,private readonly canvas:HTMLCanvasElement,private readonly architecture:Object3D,content:Object3D,rings:Object3D|undefined,private readonly projection:WallProjection,private readonly viewSelector:HTMLSelectElement,private readonly viewport:HTMLElement){
  const add=(object:Object3D,type:Exhibit['type'],title:string,description:string,view:string)=>{
   const box=new Box3().setFromObject(object);
   const e={id:object.userData.sourceComponent??object.uuid,title,type,description,object,view,originalScale:object.scale.clone(),originalPosition:object.position.clone(),bottom:box.min.y,growth:1,targetGrowth:1};this.exhibits.push(e);this.targets.add(object);object.userData.interactionId=e.id;object.userData.interactionEnabled=true;
  };
  let ring=0;for(const object of [...rings?.children??[]]){
   // Identify the placed record-player disc, not a shared tree-ring asset name.
   if(object.userData.sourceComponent?.endsWith('PersistentLevel.StaticMeshActor_128.StaticMeshComponent0')){
    const centre=new Box3().setFromObject(object).getCenter(new Vector3());this.spinPivot.position.copy(centre);rings!.add(this.spinPivot);this.spinPivot.attach(object);
    add(object,'turntable','Turntable study','The tree-ring disc rotates automatically at 33⅓ RPM. You can pause the rotation for a closer look.','turntable');
   }else add(object,'ring',`${(object.userData.treeRecord as TreeRecord|undefined)?.species??'Tree ring'} — Study ${++ring}`,'Look closely at the concentric rings, cracks and grain of this wood cross-section.','turntable');
  }
  for(const object of content.children){
   const category=object.userData.category;
   if(category==='plants'){
    const titles:Record<string,string>={SM_sfhhN_VarA:'Pink cordyline',SM_ylfrbhl_tier_1:'Desert cactus',SM_ylgscdu_tier_1:'Cactus cluster',SM_tjejafeia_VarB:'Cat palm',SM_xf5lebcqx_VarG:'Silvery glade fern'};
    add(object,'plant',titles[object.name]??'Plant study','Explore a slow growth study. Reset returns the plant to its original size. This is an artistic preview rather than a botanical simulation.','plants');
   }else if(category==='textile')add(object,'fabric',object.name.includes('Panel 3')?'Other World — title fabric':'Other World — printed fabric','Printed sheer fabric hangs in soft folds. Move around the panel to see the print, transmitted light and woven surface.','player');
   else if(object.name==='Water gallery - algae pond')add(object,'water','The mediated motion','A straight timber path crosses a shallow, algae-covered pond. Small waves and slow local currents animate the surface.','water');
  }
  const artworkLinks=[
   {name:'Rectangle2',mesh:'Rectangle_E0A32C5C',title:'Bartholomäus Traubeck — Years',href:'https://traubeck.com/works/years',view:'player'},
   {name:'Rectangle3',mesh:'Rectangle_F4637F46',title:'Interactive Plant Growing',href:'https://zkm.de/en/artworks/interactive-plant-growing',view:'plants'},
   {name:'Rectangle4',mesh:'Rectangle_F4637F46',title:'We are Entanglement',href:'https://artificialnature.net/',view:'projection'},
   {name:'Rectangle5',mesh:'Rectangle_F4637F46',title:'The mediated motion',href:'https://olafureliasson.net/artwork/the-mediated-motion-2001/',view:'water'},
  ];
  for(const link of artworkLinks){
   const plaque=content.getObjectByName(link.name);
   if(!plaque||(!plaque.userData.artworkLink&&!plaque.userData.sourceMesh?.includes(link.mesh)))continue;
   add(plaque,'link',link.title,'Open the artwork page in a new tab.',link.view);
   this.exhibits[this.exhibits.length-1].href=link.href;
  }
  const projectionActor=architecture.getObjectByName('East entry wall 00');if(projectionActor)add(projectionActor,'projection','We are Entanglement','The gallery video plays across three calibrated wall surfaces. You can pause it, restart it, or preview a different video from your device.','projection');
  // All receiver segments open the same projection controls.
  for(const name of ['WC lobby 01','Curved east perimeter - curtain side']){const actor=architecture.getObjectByName(name);if(actor)this.targets.add(actor);}
  const turntable=content.getObjectByName('TurnTable_Table');if(turntable)this.targets.add(turntable);
  this.toolbar.className='exhibit-toolbar';const explore=document.createElement('button');explore.textContent='Explore exhibits';explore.addEventListener('click',()=>this.open());
  this.motion.addEventListener('click',()=>this.toggleMotion());const reset=document.createElement('button');reset.textContent='Reset exhibits';reset.addEventListener('click',()=>{this.reset();if(this.selected)this.renderDetail();});this.toolbar.append(explore,this.motion,reset);
  this.panel.className='exhibit-panel';this.panel.hidden=true;this.panel.setAttribute('role','dialog');this.panel.setAttribute('aria-modal','true');this.panel.setAttribute('aria-label','Exhibit details');
  const close=this.closeButton;close.className='exhibit-close';close.textContent='Close';close.addEventListener('click',()=>this.close(true));
  this.backdrop.className='exhibit-backdrop';this.backdrop.hidden=true;this.backdrop.addEventListener('click',()=>this.close(true));
  const title=document.createElement('h2');title.textContent='Explore the exhibition';this.list.className='exhibit-list';
  for(const exhibit of this.exhibits){
   if(exhibit.type==='link'){
    const link=document.createElement('a');link.href=exhibit.href!;link.target='_blank';link.rel='noopener noreferrer';link.textContent=exhibit.title+' ↗';link.setAttribute('aria-label',exhibit.title+' (opens in a new tab)');this.list.append(link);
   }else{const button=document.createElement('button');button.textContent=exhibit.title;button.dataset.exhibitId=exhibit.id;button.addEventListener('click',()=>this.select(exhibit.id));this.list.append(button);}
  }
  this.detail.className='exhibit-detail';this.panel.append(close,title,this.list,this.detail);
  this.hint.className='interaction-hint';this.hint.textContent=this.defaultHint;
  this.plantScreen=new PlantScreenVideo(content,state=>{
   this.viewport.dataset.plantVideo=state;
   this.hint.textContent=state==='error'?'Video could not play. Release and hold a plant to try again.':state==='playing'?'Release the plant to stop the video':state==='loading'?'Loading plant video — keep holding':this.defaultHint;
  });
  document.querySelector('#app')!.append(this.toolbar,this.backdrop,this.panel,this.hint);
  canvas.addEventListener('pointerdown',this.onDown);canvas.addEventListener('pointermove',this.onHoverMove);canvas.addEventListener('pointerleave',this.onHoverLeave);canvas.addEventListener('click',this.onClick,true);window.addEventListener('keydown',this.onKey);window.addEventListener('blur',this.onHoverLeave);
  canvas.addEventListener('pointerdown',this.onPlantDown,true);canvas.addEventListener('lostpointercapture',this.onPlantUp);
  canvas.addEventListener('exhibition-touch-navigation',this.onTouchNavigation);
  window.addEventListener('pointerup',this.onPlantUp,true);window.addEventListener('pointercancel',this.onPlantUp,true);
  window.addEventListener('blur',this.stopPlantVideo);document.addEventListener('visibilitychange',this.onVisibility);
  this.syncMotion();this.viewport.dataset.interactiveExhibits=String(this.exhibits.length);
 }
 private readonly onDown=(e:PointerEvent)=>{this.down={x:e.clientX,y:e.clientY,locked:document.pointerLockElement===this.canvas};};
 private readonly onTouchNavigation=()=>{
  // The gesture now owns capture. Stop any plant hold without releasing the
  // thumb's capture, and prevent its eventual click from opening an exhibit.
  this.heldPlant=undefined;this.stopPlantVideo();this.down=undefined;this.clearHover();
 };
 private readonly onPlantDown=(event:PointerEvent)=>{
  if(!event.isPrimary||event.button!==0)return;
  this.suppressPlantClick=false;
  if(!this.panel.hidden)return;
  const rect=this.canvas.getBoundingClientRect(),uv=new Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
  const exhibit=this.exhibitAt(uv);if(exhibit?.type!=='plant')return;
  event.preventDefault();event.stopImmediatePropagation();this.down=undefined;this.suppressPlantClick=true;
  this.heldPlant={pointer:event.pointerId,exhibit};this.dragging=false;
  this.viewport.dispatchEvent(new CustomEvent('plant-interacted',{detail:{id:exhibit.id}}));
  this.canvas.setPointerCapture(event.pointerId);this.plantScreen.start();
 };
 private readonly onPlantUp=(event:PointerEvent)=>{if(this.heldPlant?.pointer===event.pointerId)this.stopPlantVideo();};
 private readonly onVisibility=()=>{if(document.hidden)this.stopPlantVideo();};
 private readonly stopPlantVideo=()=>{
  const held=this.heldPlant;this.heldPlant=undefined;this.dragging=false;this.plantScreen.stop();
  if(held&&this.canvas.hasPointerCapture(held.pointer))this.canvas.releasePointerCapture(held.pointer);
 };
 private readonly onHoverMove=(e:PointerEvent)=>{
  const rect=this.canvas.getBoundingClientRect();this.hoverPosition=new Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
  this.dragging=e.buttons!==0;if(this.dragging)this.clearHover();
 };
 private readonly onHoverLeave=()=>{this.hoverPosition=undefined;this.dragging=false;this.clearHover();};
 private clearHover(){this.hoveredTree=undefined;delete this.viewport.dataset.hoveredTree;this.canvas.removeAttribute('title');if(this.canvas.style.cursor==='pointer')this.canvas.style.cursor=this.viewport.dataset.lookMode==='orbit'?'auto':'grab';}
 private updateHover(time:number){
  if(this.heldPlant){this.hoveredTree=this.heldPlant.exhibit.object;this.viewport.dataset.hoveredTree=this.heldPlant.exhibit.id;this.canvas.style.cursor='pointer';return;}
  if(document.hidden||!this.panel.hidden||this.dragging||!this.hoverPosition){this.clearHover();return;}
  if(time-this.hoverTime<33)return;this.hoverTime=time;
  const exhibit=this.exhibitAt(this.hoverPosition);
  if(exhibit&&(exhibit.type==='ring'||exhibit.type==='turntable'||exhibit.type==='plant'||exhibit.type==='link')){this.hoveredTree=exhibit.object;this.viewport.dataset.hoveredTree=exhibit.id;this.canvas.style.cursor='pointer';}
  else this.clearHover();
  if(exhibit?.type==='link')this.canvas.title=`Open ${exhibit.title} (new tab)`;else this.canvas.removeAttribute('title');
 }
 private readonly onClick=(e:MouseEvent)=>{
  if(this.suppressPlantClick){this.suppressPlantClick=false;e.preventDefault();e.stopImmediatePropagation();return;}
  if(!this.down)return;
  if(!this.panel.hidden)return;
  if(!this.down.locked&&Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y)>5)return;
  const rect=this.canvas.getBoundingClientRect(),uv=this.down.locked?new Vector2():new Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
  if(this.pick(uv)){e.preventDefault();e.stopImmediatePropagation();}
 };
 private readonly onKey=(e:KeyboardEvent)=>{
  if(e.code==='Escape'&&this.heldPlant)this.stopPlantVideo();
  if(!this.panel.hidden&&e.code==='Tab'){
   const items=[...this.panel.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([hidden]):not([disabled]),a[href]')].filter(n=>!n.hidden&&n.getClientRects().length>0);
   const first=items[0],last=items[items.length-1];
   if(!this.panel.contains(document.activeElement)){e.preventDefault();(e.shiftKey?last:first)?.focus();}
   else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
   return;
  }
  if(e.code==='Escape'&&!this.panel.hidden){e.preventDefault();this.close();return;}
  if(e.code==='KeyE'&&document.pointerLockElement===this.canvas&&!e.repeat){e.preventDefault();this.pick(new Vector2());}
 };
 private pick(uv:Vector2){
  const exhibit=this.exhibitAt(uv);if(!exhibit)return false;this.select(exhibit.id);return true;
 }
 private exhibitAt(uv:Vector2):Exhibit|undefined {
  this.camera.updateMatrixWorld();this.raycaster.setFromCamera(uv,this.camera);this.raycaster.far=document.pointerLockElement===this.canvas?4:20;
  const roots=[this.architecture,...this.targets];const hits=this.raycaster.intersectObjects(roots,true);
  for(const hit of hits){
   let visible=true;for(let ancestor:Object3D|null=hit.object;ancestor;ancestor=ancestor.parent)if(!ancestor.visible){visible=false;break;}if(!visible)continue;
   let node:Object3D|null=hit.object,target:Object3D|undefined;
   while(node){if(this.targets.has(node)){target=node;break;}node=node.parent;}
   if(target){
    const exhibit=this.exhibits.find(x=>x.object===target)??this.exhibits.find(x=>x.type===(target.name==='TurnTable_Table'?'turntable':'projection'));
    return exhibit;
   }
   // A wall occludes exhibits behind it. Invisible helper geometry is not selectable.
   if(hit.object instanceof Mesh&&hit.object.visible)return undefined;
  }
  return undefined;
 }
 open(){
  this.stopPlantVideo();
  this.preview.hide();
  this.clearHover();
  this.panel.classList.remove('tree-popup','plant-popup');this.backdrop.hidden=true;
  this.closeButton.textContent='Close';
  this.closeButton.removeAttribute('aria-label');
  this.panel.setAttribute('aria-label','Exhibit details');this.panel.removeAttribute('aria-labelledby');
  this.panel.removeAttribute('aria-describedby');
  if(this.panel.hidden)this.openedWhileWalking=this.viewport.dataset.navigationMode==='walk';
  if(this.panel.hidden)this.focusBefore=document.activeElement instanceof HTMLElement?document.activeElement:undefined;
  if(document.pointerLockElement)document.exitPointerLock();this.panel.hidden=false;this.panel.querySelector<HTMLButtonElement>('.exhibit-close')!.focus();this.viewport.dataset.exhibitPanel='open';
 }
 select(id:string){
  const exhibit=this.exhibits.find(e=>e.id===id);if(!exhibit)throw new Error('Unknown exhibit');
  if(exhibit.type==='link'){window.open(exhibit.href!,'_blank','noopener,noreferrer');return;}
  if(this.selected!==exhibit){this.narration.stop();this.ringInspection.reset();this.viewport.dataset.ringInspection='idle';}this.selected=exhibit;this.open();this.renderDetail();
  if(exhibit.type==='ring'||exhibit.type==='turntable'||exhibit.type==='plant'){
   this.panel.classList.add('tree-popup');this.backdrop.hidden=false;
   this.panel.classList.toggle('plant-popup',exhibit.type==='plant');
   this.closeButton.textContent='\u00d7';this.closeButton.setAttribute('aria-label',this.openedWhileWalking?'Close and continue walking':'Close');
   this.panel.setAttribute('aria-labelledby','tree-popup-title');this.panel.setAttribute('aria-describedby','tree-popup-description');
  }
  this.viewport.dataset.selectedExhibit=id;this.viewport.dataset.selectedExhibitType=exhibit.type;
  if(exhibit.type==='ring')this.viewport.dispatchEvent(new CustomEvent('tree-ring-interacted',{detail:{id}}));
 }
 private button(label:string,action:()=>void){const b=document.createElement('button');b.textContent=label;b.addEventListener('click',action);this.detailContent.append(b);return b;}
 private renderDetail(){
  const e=this.selected;if(!e)return;this.detail.replaceChildren();this.detailContent=this.detail;
  if(e.type==='ring'||e.type==='turntable'||e.type==='plant'){
   this.detailContent=document.createElement('div');this.detailContent.className='tree-info';
   this.detail.append(this.preview.element,this.detailContent);this.preview.show(e.object,this.camera.position,e.title,e.type==='plant');
  }
  const title=document.createElement('h3'),description=document.createElement('p');title.textContent=e.title;description.textContent=e.description;this.detailContent.append(title,description);
  if(e.type==='ring'||e.type==='turntable'){
   const record=e.object.userData.treeRecord as TreeRecord|undefined;
   title.id='tree-popup-title';description.id='tree-popup-description';
   const species=record?.species??record?.title??e.title,scientific=species.match(/^(.*?)\s*\((.*?)\)\s*$/);
   title.textContent=scientific?scientific[1]:species;if(scientific){const latin=document.createElement('em');latin.textContent=` (${scientific[2]})`;title.append(latin);}
   description.remove();
   appendTreeFacts(this.detailContent,record,true);
   const story=this.detailContent.querySelector('.tree-story');if(story)story.id='tree-popup-description';
   if(record?.audioUrl||!LOCAL_AUDIO)this.narration.attach(this.detailContent,record?.audioUrl,species);
  }else if(e.type==='plant'){
   title.id='tree-popup-title';description.id='tree-popup-description';
   description.textContent='Explore its form, leaves and silhouette.';
   const note=document.createElement('p');note.textContent=e.description;this.detailContent.append(note);
  }else this.button('View this gallery',()=>{this.close();this.viewSelector.value=e.view;this.viewSelector.dispatchEvent(new Event('change'));});
  if(e.type==='plant'){
   this.button('Early growth',()=>{e.targetGrowth=.75;this.paused=false;this.syncMotion();this.viewport.dataset.plantGrowth='early';});
   this.button('Grow plant',()=>{e.targetGrowth=1.22;this.paused=false;this.syncMotion();this.viewport.dataset.plantGrowth='growing';});
   this.button('Reset plant',()=>{e.targetGrowth=1;e.growth=1;e.object.scale.copy(e.originalScale);e.object.position.copy(e.originalPosition);this.shadowChanges.add(e.object);this.viewport.dataset.plantGrowth='original';});
  }
  if(e.type==='turntable')this.button(this.spinning?'Stop rotation':'Start rotation',()=>{this.spinning=!this.spinning;if(this.spinning)this.paused=false;this.shadowChanges.add(this.spinPivot);this.syncMotion();this.renderDetail();this.viewport.dataset.turntable=this.spinning?'rotating':'stopped';});
  if(e.type==='turntable')this.button('Reset rotation',()=>{this.spinPivot.rotation.y=0;this.shadowChanges.add(this.spinPivot);this.renderDetail();});
  if(e.type==='projection'){
   this.button(this.projection.enabled.value?'Switch projection off':'Switch projection on',()=>{this.projection.toggle();this.renderDetail();this.viewport.dataset.projection=this.projection.enabled.value?'on':'off';});
   const input=document.createElement('input');input.type='file';input.accept='video/*';input.hidden=true;input.setAttribute('aria-label','Choose a local projection video');
   const state=document.createElement('p');state.className='media-state';state.textContent=this.projection.mediaStatus;
   input.addEventListener('change',()=>{const file=input.files?.[0];if(!file)return;state.textContent='Opening video...';void this.projection.loadVideo(file).then(loaded=>{if(!loaded)return;playback.disabled=false;state.textContent=this.projection.mediaStatus;this.paused=false;this.syncMotion();this.viewport.dataset.projectionMedia='local-video';}).catch(()=>{state.textContent='This video could not be played. The original image has been restored.';});});
   const playback=this.button('Pause / resume video',()=>{this.projection.toggleVideoPlayback();state.textContent=this.projection.mediaStatus;});playback.disabled=!this.projection.hasVideo;
   this.button('Choose local video',()=>input.click());this.button('Restart gallery video',()=>{state.textContent='Opening gallery video...';void this.projection.restoreGalleryVideo().then(()=>{playback.disabled=false;state.textContent=this.projection.mediaStatus;this.viewport.dataset.projectionMedia='gallery-video';}).catch(()=>{state.textContent='The gallery video could not play.';});});this.detail.append(input,state);
  }
  if(e.type==='water')this.button(this.paused?'Resume currents':'Pause currents',()=>{this.toggleMotion();this.renderDetail();});
 }
 close(resumeWalking=false){this.preview.hide();this.narration.stop();this.ringInspection.reset();this.viewport.dataset.ringInspection='idle';this.panel.hidden=true;this.backdrop.hidden=true;this.viewport.dataset.exhibitPanel='closed';this.focusBefore?.focus();if(resumeWalking&&this.openedWhileWalking)this.canvas.dispatchEvent(new Event('exhibit-resume-walking'));this.openedWhileWalking=false;}
 private syncMotion(){this.motion.textContent=this.paused?'Resume motion':'Pause motion';this.projection.setPaused(this.paused);this.viewport.dataset.motion=this.paused?'paused':'running';this.viewport.dataset.turntable=this.spinning?(this.paused?'paused':'rotating'):'stopped';}
 private toggleMotion(){this.paused=!this.paused;this.syncMotion();}
 update(time:number){
  this.updateHover(time);
  const dt=this.lastTime?Math.min(.05,Math.max(0,(time-this.lastTime)/1000)):0;this.lastTime=time;this.preview.update(dt,this.paused);if(this.paused||document.hidden)return;this.elapsed+=dt;
  this.viewport.dataset.ringInspection=this.ringInspection.update(dt)?'playing':'idle';
  if(this.spinning){this.spinPivot.rotation.y+=dt*Math.PI*2*33.333/60;this.shadowChanges.add(this.spinPivot);}
  for(const e of this.exhibits)if(e.type==='plant'&&Math.abs(e.growth-e.targetGrowth)>.0001){
   e.growth+=(e.targetGrowth-e.growth)*(1-Math.exp(-dt*.7));e.object.scale.copy(e.originalScale).multiplyScalar(e.growth);e.object.position.copy(e.originalPosition);e.object.position.y+=(e.originalPosition.y-e.bottom)*(e.growth-1);this.shadowChanges.add(e.object);
  }
 }
 takeShadowChanges(time:number){if(time-this.shadowTime<.5)return [];this.shadowTime=time;const changed=[...this.shadowChanges];this.shadowChanges.clear();return changed;}
 reset(restoreProjection=true){this.stopPlantVideo();this.preview.hide();this.narration.stop();this.clearHover();this.ringInspection.reset();this.viewport.dataset.ringInspection='idle';for(const e of this.exhibits){e.growth=e.targetGrowth=1;e.object.scale.copy(e.originalScale);e.object.position.copy(e.originalPosition);}this.exhibits.filter(e=>e.type==='plant').forEach(e=>this.shadowChanges.add(e.object));this.shadowChanges.add(this.spinPivot);this.spinning=true;this.spinPivot.rotation.y=0;this.elapsed=0;if(restoreProjection)void this.projection.restoreGalleryVideo().catch(()=>{this.viewport.dataset.projectionMedia='video-error';});this.projection.enabled.value=1;this.viewport.dataset.plantGrowth='original';this.viewport.dataset.turntable=this.paused?'paused':'rotating';this.viewport.dataset.projection='on';this.viewport.dataset.projectionMedia='gallery-video';}
 dispose(){this.canvas.removeEventListener('exhibition-touch-navigation',this.onTouchNavigation);this.reset(false);this.plantScreen.dispose();this.canvas.removeEventListener('pointerdown',this.onPlantDown,true);this.canvas.removeEventListener('lostpointercapture',this.onPlantUp);window.removeEventListener('pointerup',this.onPlantUp,true);window.removeEventListener('pointercancel',this.onPlantUp,true);window.removeEventListener('blur',this.stopPlantVideo);document.removeEventListener('visibilitychange',this.onVisibility);this.preview.dispose();this.narration.dispose();this.canvas.removeEventListener('pointermove',this.onHoverMove);this.canvas.removeEventListener('pointerleave',this.onHoverLeave);window.removeEventListener('blur',this.onHoverLeave);this.canvas.removeEventListener('pointerdown',this.onDown);this.canvas.removeEventListener('click',this.onClick,true);window.removeEventListener('keydown',this.onKey);this.toolbar.remove();this.panel.remove();this.backdrop.remove();this.hint.remove();}
}
