import type { Chapter } from './chapters';

/** A temporary, non-interactive title driven by committed room transitions. */
export class RoomTitle {
  readonly element=document.createElement('section');
  private readonly copy=document.createElement('div');
  private readonly number=document.createElement('p');
  private readonly name=document.createElement('h2');
  private readonly line=document.createElement('p');
  private readonly filter:SVGSVGElement;
  private readonly alpha:SVGFEFuncAElement;
  private readonly drift:SVGFEDisplacementMapElement;
  private readonly blur:SVGFEGaussianBlurElement;
  private frame=0;
  constructor(){
    this.element.className='chapter-indicator chapter-arrival';this.element.hidden=true;
    this.element.setAttribute('aria-live','polite');this.element.setAttribute('aria-atomic','true');
    this.copy.className='chapter-arrival-copy';this.number.className='chapter-card-number';this.line.className='chapter-card-line';
    this.copy.append(this.number,this.name,this.line);
    this.filter=document.createElementNS('http://www.w3.org/2000/svg','svg');
    this.filter.classList.add('chapter-mist-filter');this.filter.setAttribute('aria-hidden','true');
    this.filter.innerHTML=`<defs><filter id="room-title-mist" x="-30%" y="-70%" width="160%" height="240%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".012 .025" numOctaves="3" seed="31" result="noise"/>
      <feColorMatrix in="noise" type="luminanceToAlpha" result="alpha"/>
      <feComponentTransfer in="alpha" result="threshold"><feFuncA type="linear" slope="7" intercept="-7"/></feComponentTransfer>
      <feGaussianBlur in="threshold" stdDeviation="2.5" result="mask"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G" result="drift"/>
      <feGaussianBlur in="drift" stdDeviation="0" result="diffusion"/>
      <feComposite in="diffusion" in2="mask" operator="in"/>
    </filter></defs>`;
    this.alpha=this.filter.querySelector('feFuncA')!;this.drift=this.filter.querySelector('feDisplacementMap')!;this.blur=this.filter.querySelector('[result="diffusion"]')!;
    this.element.append(this.filter,this.copy);
  }
  show(chapter:Chapter|undefined){
    cancelAnimationFrame(this.frame);this.frame=0;this.element.hidden=true;
    if(!chapter)return;
    this.number.textContent=`Chapter ${chapter.number} / 04`;this.name.textContent=chapter.name;this.line.textContent=chapter.introduction;
    const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
    const mist=!reduced&&typeof SVGFEComponentTransferElement!=='undefined'&&CSS.supports('filter','url("#room-title-mist")');
    this.copy.style.opacity='0';this.copy.style.filter=mist?'url("#room-title-mist")':'none';
    this.element.hidden=false;this.element.dataset.phase='revealing';
    const start=performance.now(),reveal=reduced?250:1700,hold=3000,exit=reduced?250:1900;
    const tick=(now:number)=>{
      const time=now-start,leaving=time>reveal+hold;
      if(time>=reveal+hold+exit){this.element.hidden=true;this.copy.style.filter='none';this.element.dataset.phase='hidden';this.frame=0;return;}
      const p=leaving?Math.min(1,(time-reveal-hold)/exit):Math.min(1,time/reveal);
      const ease=p*p*(3-2*p),visibility=leaving?1-ease:ease;
      this.element.dataset.phase=leaving?'dissolving':time<reveal?'revealing':'holding';
      this.copy.style.opacity=String(visibility);
      if(mist){
        this.alpha.setAttribute('intercept',String(-7+visibility*8));
        this.drift.setAttribute('scale',String((1-visibility)*22));
        this.blur.setAttribute('stdDeviation',String((1-visibility)*5));
      }else if(!reduced)this.copy.style.filter=`blur(${(1-visibility)*8}px)`;
      this.frame=requestAnimationFrame(tick);
    };
    this.frame=requestAnimationFrame(tick);
  }
  dispose(){cancelAnimationFrame(this.frame);this.element.remove();}
}
