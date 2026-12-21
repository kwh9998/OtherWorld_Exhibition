import { Vector3, type Object3D, type PerspectiveCamera } from 'three';
import { ChapterDetector } from './ChapterDetector';
import { ChapterInterface } from './ChapterInterface';
import { chapters, chapterTiming, type Chapter, type ChapterId } from './chapters';

const visitedKey='otherworld.chapter-introductions.v1';

/** Session/UI state is separate from geometry queries and DOM rendering. */
export class ChapterStorytelling {
  readonly detector:ChapterDetector;
  readonly view:ChapterInterface;
  private active?:Chapter;
  private readonly visited=new Set<ChapterId>();
  private pending?:ChapterId;
  private pendingSince=0;
  private hasPending=false;
  private lastSample=-Infinity;
  private debug?:{dispose():void};
  private disposed=false;
  private readonly plantCentre?:Vector3;
  private plantPromptCompleted=false;
  private ringPromptCompleted=false;
  private readonly introductionCounts:Partial<Record<ChapterId,number>>={};
  constructor(architecture:Object3D,private readonly camera:PerspectiveCamera,private readonly viewport:HTMLElement,private readonly eyeHeight:()=>number,onReadingChange:(open:boolean)=>void,plants:readonly Object3D[]=[]){
    this.detector=new ChapterDetector(architecture);
    try{const saved=JSON.parse(sessionStorage.getItem(visitedKey)??'[]');if(Array.isArray(saved))for(const c of chapters)if(saved.includes(c.id))this.visited.add(c.id);}catch{/* Memory-only visits still work when storage is unavailable. */}
    this.view=new ChapterInterface(document.querySelector<HTMLElement>('#app')!,onReadingChange);
    this.viewport.addEventListener('plant-interacted',this.onPlantInteracted);
    this.viewport.addEventListener('tree-ring-interacted',this.onRingInteracted);
    if(plants.length){
      this.plantCentre=new Vector3();const position=new Vector3();
      for(const plant of plants)this.plantCentre.add(plant.getWorldPosition(position));
      this.plantCentre.divideScalar(plants.length);
    }
    if(import.meta.env.DEV&&new URLSearchParams(location.search).get('chapterDebug')==='1'){
      void import('./ChapterDebug').then(({ChapterDebug})=>{
        if(!this.disposed)this.debug=new ChapterDebug(this.detector,architecture.parent!,this.viewport,this.eyeHeight);
      });
    }
  }
  get current(){return this.active?.id;}
  get statistics(){return{current:this.current,introductions:{...this.introductionCounts},zones:this.detector.zones.map(z=>({id:z.chapter.id,floors:z.floorNames,triangles:z.triangles.length,bounds:{min:z.bounds.min.toArray(),max:z.bounds.max.toArray()}}))};}
  /** Called by the existing exhibition animation loop. Geometry is sampled at 10 Hz. */
  update(time:number){
    if(this.viewport.dataset.exhibitPanel==='open')this.view.close(false);
    if(time-this.lastSample<chapterTiming.sampleMs)return;this.lastSample=time;
    this.updatePrompt();
    const match=this.detector.match(this.camera.position,this.eyeHeight(),this.active?.id),id=match?.zone.chapter.id;
    if(id===this.active?.id){this.hasPending=false;return;}
    if(!this.hasPending||id!==this.pending){this.pending=id;this.pendingSince=time;this.hasPending=true;return;}
    if(time-this.pendingSince<(id?chapterTiming.enterDwellMs:chapterTiming.exitDwellMs))return;
    this.hasPending=false;this.active=match?.zone.chapter;
    const introduce=!!this.active&&!this.visited.has(this.active.id);
    if(this.active&&introduce){
      this.visited.add(this.active.id);this.introductionCounts[this.active.id]=(this.introductionCounts[this.active.id]??0)+1;
      try{sessionStorage.setItem(visitedKey,JSON.stringify([...this.visited]));}catch{/* No persistence required outside this session. */}
    }
    this.view.setChapter(this.active,introduce);
    this.updatePrompt();
    // Only write chapter UI state on a committed chapter transition.
    this.viewport.dataset.chapter=this.active?.id??'';this.viewport.dataset.chapterNumber=this.active?.number??'';
    this.viewport.dispatchEvent(new CustomEvent('chapterchange',{detail:{id:this.active?.id}}));
  }
  private updatePrompt(){
    // Prompt near the five pedestal plants, rather than at the ramp approach.
    const centre=this.plantCentre,p=this.camera.position;
    const ringPrompt=this.active?.id==='self'&&!this.ringPromptCompleted&&this.viewport.dataset.exhibitPanel!=='open';
    const plantPrompt=!this.plantPromptCompleted&&this.active?.id==='individuality'&&!!centre&&Math.hypot(p.x-centre.x,p.z-centre.z)<=4.5;
    this.view.setPromptVisible(ringPrompt||plantPrompt);
  }
  private readonly onRingInteracted=()=>{
    this.ringPromptCompleted=true;if(this.active?.id==='self')this.view.setPromptVisible(false);
  };
  private readonly onPlantInteracted=()=>{
    if(this.plantPromptCompleted)return;
    this.plantPromptCompleted=true;this.view.setPromptVisible(false);
  };
  dispose(){this.disposed=true;this.viewport.removeEventListener('plant-interacted',this.onPlantInteracted);this.viewport.removeEventListener('tree-ring-interacted',this.onRingInteracted);this.debug?.dispose();this.view.dispose();}
}
