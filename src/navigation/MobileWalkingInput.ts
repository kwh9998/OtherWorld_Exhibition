import { Vector2 } from 'three';

interface Thumb {id:number;move:boolean;x:number;y:number;lastX:number;lastY:number;claimed:boolean}

/** Floating left-thumb joystick and independent right-thumb look. Taps still
 * reach exhibits; a drag claims navigation before it can select an artwork. */
export class MobileWalkingInput {
  readonly movement=new Vector2();
  private readonly pointers=new Map<number,Thumb>();
  private readonly root=document.createElement('div');
  private readonly stick=document.createElement('div');
  private readonly nub=document.createElement('span');
  private suppressClickUntil=0;
  private suppressedPointer=-1;
  constructor(private readonly canvas:HTMLCanvasElement,private readonly allowed:()=>boolean,private readonly turn:(dx:number,dy:number)=>void){
    this.root.className='mobile-walk-controls';this.root.hidden=true;this.root.setAttribute('aria-hidden','true');
    this.root.innerHTML='<span class="mobile-move-label">Slide & hold to walk</span><span class="mobile-look-label">Drag to look</span>';
    this.stick.className='mobile-thumb-stick';this.stick.hidden=true;this.nub.className='mobile-thumb-nub';this.stick.append(this.nub);this.root.append(this.stick);
    document.querySelector('#app')!.append(this.root);
    canvas.addEventListener('pointerdown',this.onDown,true);canvas.addEventListener('pointermove',this.onMove,true);
    canvas.addEventListener('pointerup',this.onUp,true);canvas.addEventListener('pointercancel',this.onUp,true);
    canvas.addEventListener('lostpointercapture',this.onUp,true);canvas.addEventListener('click',this.onClick,true);
    window.addEventListener('blur',this.reset);document.addEventListener('visibilitychange',this.reset);window.addEventListener('orientationchange',this.reset);
  }
  sync():void {this.root.hidden=!this.allowed();if(this.root.hidden)this.reset();}
  private readonly onDown=(event:PointerEvent)=>{
    if(event.pointerType!=='touch'||!this.allowed())return;
    const rect=this.canvas.getBoundingClientRect(),move=event.clientX<rect.left+rect.width*.5;
    if([...this.pointers.values()].some(p=>p.move===move))return;
    this.pointers.set(event.pointerId,{id:event.pointerId,move,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,claimed:false});
    this.canvas.setPointerCapture(event.pointerId);
  };
  private readonly onMove=(event:PointerEvent)=>{
    const p=this.pointers.get(event.pointerId);if(!p)return;
    if(!this.allowed()){this.reset();return;}
    const dx=event.clientX-p.x,dy=event.clientY-p.y;
    if(!p.claimed&&Math.hypot(dx,dy)>=8){
      p.claimed=true;this.canvas.dispatchEvent(new Event('exhibition-touch-navigation'));
      if(p.move){this.stick.hidden=false;this.stick.style.left=`${p.x}px`;this.stick.style.top=`${p.y}px`;}
    }
    if(p.claimed){
      event.preventDefault();event.stopImmediatePropagation();
      if(p.move){
        const length=Math.hypot(dx,dy),radius=56,amount=Math.min(1,Math.max(0,(length-8)/(radius-8)));
        this.movement.set(dx/Math.max(1,length)*amount,-dy/Math.max(1,length)*amount);
        const scale=Math.min(1,radius/Math.max(1,length));this.nub.style.transform=`translate(${dx*scale}px,${dy*scale}px)`;
      }else this.turn(event.clientX-p.lastX,event.clientY-p.lastY);
    }
    p.lastX=event.clientX;p.lastY=event.clientY;
  };
  private readonly onUp=(event:PointerEvent)=>{
    const p=this.pointers.get(event.pointerId);if(!p)return;
    this.pointers.delete(event.pointerId);
    if(p.move){this.movement.set(0,0);this.stick.hidden=true;}
    if(p.claimed){this.suppressClickUntil=performance.now()+650;this.suppressedPointer=p.id;event.preventDefault();event.stopImmediatePropagation();}
    if(this.canvas.hasPointerCapture(p.id))this.canvas.releasePointerCapture(p.id);
  };
  private readonly onClick=(event:MouseEvent)=>{
    if(performance.now()<this.suppressClickUntil&&(('pointerId' in event&&(event as PointerEvent).pointerId===this.suppressedPointer)||!('pointerType' in event))){event.preventDefault();event.stopImmediatePropagation();}
  };
  readonly reset=()=>{
    const ids=[...this.pointers.keys()];this.pointers.clear();this.movement.set(0,0);this.stick.hidden=true;
    for(const id of ids)if(this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id);
  };
  dispose():void {
    this.reset();this.root.remove();
    this.canvas.removeEventListener('pointerdown',this.onDown,true);this.canvas.removeEventListener('pointermove',this.onMove,true);
    this.canvas.removeEventListener('pointerup',this.onUp,true);this.canvas.removeEventListener('pointercancel',this.onUp,true);
    this.canvas.removeEventListener('lostpointercapture',this.onUp,true);this.canvas.removeEventListener('click',this.onClick,true);
    window.removeEventListener('blur',this.reset);document.removeEventListener('visibilitychange',this.reset);window.removeEventListener('orientationchange',this.reset);
  }
}
