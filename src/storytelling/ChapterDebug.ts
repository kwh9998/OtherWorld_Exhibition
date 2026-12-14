import { Box3, Box3Helper, Color, Object3D } from 'three';
import type { ChapterDetector, ChapterZone } from './ChapterDetector';

/** Loaded only by development builds with ?chapterDebug=1. No shipped helpers. */
export class ChapterDebug {
  private readonly element=document.createElement('details');
  private readonly helpers:{zone:ChapterZone;helper:Box3Helper}[]=[];
  private readonly status=document.createElement('p');
  constructor(detector:ChapterDetector,private readonly scene:Object3D,private readonly viewport:HTMLElement,private readonly eyeHeight:()=>number){
    this.element.className='chapter-debug';this.element.open=true;
    const summary=document.createElement('summary');summary.textContent='Chapter zones · development';
    const note=document.createElement('p');note.textContent='Envelopes show camera-height bands. Exact floor triangles determine entry. Edits affect this page only.';
    this.element.append(summary,note,this.status);
    detector.zones.forEach((zone,index)=>{
      const helper=new Box3Helper(new Box3(),new Color().setHSL(index*.22,.55,.6));helper.name=`Chapter debug - ${zone.chapter.id}`;helper.renderOrder=100;for(const material of Array.isArray(helper.material)?helper.material:[helper.material])material.depthTest=false;scene.add(helper);this.helpers.push({zone,helper});
      const section=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=zone.chapter.name;section.append(legend);
      for(const [name,read,write] of [
        ['Min X',()=>zone.bounds.min.x,(v:number)=>zone.bounds.min.x=v],['Max X',()=>zone.bounds.max.x,(v:number)=>zone.bounds.max.x=v],
        ['Min Z',()=>zone.bounds.min.z,(v:number)=>zone.bounds.min.z=v],['Max Z',()=>zone.bounds.max.z,(v:number)=>zone.bounds.max.z=v],
        ['Ground Y offset',()=>zone.groundOffset,(v:number)=>zone.groundOffset=v],['Vertical tolerance',()=>zone.tolerance,(v:number)=>zone.tolerance=Math.max(.05,v)],
      ] as const){
        const label=document.createElement('label'),input=document.createElement('input');label.textContent=name;input.type='number';input.step='.05';input.value=read().toFixed(3);input.setAttribute('aria-label',`${zone.chapter.name} ${name}`);
        input.addEventListener('input',()=>{if(Number.isFinite(input.valueAsNumber)){write(input.valueAsNumber);this.refresh();}});label.append(input);section.append(label);
      }
      const reset=document.createElement('button');reset.textContent='Reset zone';reset.type='button';reset.addEventListener('click',()=>{zone.bounds.copy(zone.sourceBounds);zone.groundOffset=0;zone.tolerance=.34;for(const input of section.querySelectorAll('input')){const name=input.getAttribute('aria-label')!;input.value=(name.endsWith('Min X')?zone.bounds.min.x:name.endsWith('Max X')?zone.bounds.max.x:name.endsWith('Min Z')?zone.bounds.min.z:name.endsWith('Max Z')?zone.bounds.max.z:name.endsWith('Ground Y offset')?0:zone.tolerance).toFixed(3);}this.refresh();});section.append(reset);this.element.append(section);
    });
    document.querySelector('#app')!.append(this.element);viewport.addEventListener('chapterchange',this.refresh);this.refresh();
    for(const event of ['pointerdown','pointerup','wheel','click','keydown'])this.element.addEventListener(event,event=>event.stopPropagation());
  }
  private readonly refresh=()=>{
    this.status.textContent=`Current: ${this.viewport.dataset.chapter||'outside chapter areas'}`;
    for(const {zone,helper} of this.helpers){helper.box.copy(zone.bounds);helper.box.min.y+=this.eyeHeight()+zone.groundOffset-zone.tolerance;helper.box.max.y+=this.eyeHeight()+zone.groundOffset+zone.tolerance;helper.updateMatrixWorld(true);}
  };
  dispose(){this.viewport.removeEventListener('chapterchange',this.refresh);this.element.remove();for(const {helper}of this.helpers){this.scene.remove(helper);helper.geometry.dispose();for(const material of Array.isArray(helper.material)?helper.material:[helper.material])material.dispose();}}
}
