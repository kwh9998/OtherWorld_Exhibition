import { mobileImmersionHint, requestMobileFullscreen } from '../ui/MobileImmersion';
import './welcome.css';

export type OpeningState = 'loading' | 'welcome' | 'entering' | 'exploring';
export const exhibitionDescription = 'OtherWorlds explores nature as a metaphor for human connection—from the inner self to our relationships with others and the larger systems we collectively form. Through digital interpretations of natural processes, visitors move through a journey from individual reflection to relationships and society. This exhibition invites visitors to step away from our human-centric viewpoint, reminding us of the subjective nature of perception itself.';

/** Live canvas stays in place; only temporary DOM/CSS effects surround it. */
export class WelcomeScreen {
  private readonly app = document.querySelector<HTMLElement>('#app')!;
  private readonly root = document.createElement('section');
  private readonly button = document.createElement('button');
  private readonly title = document.createElement('h1');
  private readonly shade = document.createElement('div');
  private readonly copy = document.createElement('div');
  private frame = 0;
  private revealTimer?:number;
  private disposed = false;
  private alpha?:SVGElement;
  private diffusion?:SVGElement;
  private displacement?:SVGElement;
  private state:OpeningState = 'loading';
  private arriving = false;

  constructor(private readonly viewport:HTMLElement){this.setState('loading');}

  show(){
    if(this.disposed||this.state!=='loading')return;
    this.setState('welcome');this.app.inert=true;this.app.dataset.openingBlocked='true';
    this.root.className='welcome-screen';this.root.setAttribute('role','dialog');this.root.setAttribute('aria-modal','true');this.root.setAttribute('aria-labelledby','welcome-title');this.root.setAttribute('aria-describedby','welcome-description');
    this.shade.className='welcome-shade';this.shade.setAttribute('aria-hidden','true');
    this.copy.className='welcome-copy';
    this.copy.style.setProperty('--welcome-arrival','0');
    this.copy.style.setProperty('--welcome-copy-arrival','0');
    this.copy.style.setProperty('--welcome-button-arrival','0');
    const subtitle=document.createElement('p');subtitle.className='welcome-subtitle';subtitle.textContent='AN IMMERSIVE TALE';
    this.title.id='welcome-title';this.title.className='welcome-title';this.title.textContent='OtherWorlds';this.title.style.opacity='0';
    const description=document.createElement('p');description.id='welcome-description';description.className='welcome-description';description.textContent=exhibitionDescription;
    this.button.type='button';this.button.className='welcome-enter glass-control';this.button.textContent='Enter the exhibition';this.button.addEventListener('click',this.enter);
    this.copy.append(subtitle,this.title,description,this.button);
    const hint=mobileImmersionHint();if(hint){const note=document.createElement('p');note.className='welcome-immersion-note';note.textContent=hint;this.copy.append(note);}this.root.append(this.shade,this.copy);document.body.append(this.root);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)this.createMist();
    this.reveal();
  }

  /** Reverse the title's mist mask while the copy softly comes into focus. */
  private reveal(){
    this.arriving=true;this.root.dataset.arriving='true';this.button.disabled=true;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration=reduced?180:1800,start=performance.now();
    const smooth=(n:number)=>{const p=Math.max(0,Math.min(1,n));return p*p*(3-2*p);};
    const paint=(p:number)=>{
      const ease=smooth(p);
      this.title.style.opacity=String(ease);
      this.copy.style.setProperty('--welcome-arrival',String(ease));
      this.copy.style.setProperty('--welcome-copy-arrival',String(smooth((p-.12)/.88)));
      this.copy.style.setProperty('--welcome-button-arrival',String(smooth((p-.35)/.65)));
      if(this.alpha&&!reduced){
        this.alpha.setAttribute('intercept',String(-8+ease*9));
        this.displacement?.setAttribute('scale',String((1-ease)*8));
        this.diffusion?.setAttribute('stdDeviation',String((1-ease)*4));
      }else this.title.style.filter=reduced?'none':`blur(${(1-ease)*6}px)`;
    };
    paint(0);
    const tick=(now:number)=>{
      if(this.disposed)return;
      const p=Math.min(1,(now-start)/duration);paint(p);
      if(p<1)this.frame=requestAnimationFrame(tick);
      else{
        this.arriving=false;delete this.root.dataset.arriving;this.button.disabled=false;
        if(!this.alpha)this.title.style.removeProperty('filter');
        this.button.focus({preventScroll:true});
      }
    };
    this.frame=requestAnimationFrame(tick);
  }

  private createMist(){
    if(typeof SVGFEComponentTransferElement==='undefined'||!CSS.supports('filter','url("#welcome-mist")'))return;
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');svg.classList.add('welcome-filter');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
    svg.innerHTML=`<defs><filter id="welcome-mist" x="-30%" y="-60%" width="160%" height="220%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.012 0.025" numOctaves="3" seed="23" result="mistNoise"/>
      <feColorMatrix in="mistNoise" type="luminanceToAlpha" result="noiseAlpha"/>
      <feComponentTransfer in="noiseAlpha" result="threshold"><feFuncA type="linear" slope="7" intercept="1"/></feComponentTransfer>
      <feGaussianBlur in="threshold" stdDeviation="2.5" result="softMask"/>
      <feDisplacementMap in="SourceGraphic" in2="mistNoise" scale="0" xChannelSelector="R" yChannelSelector="G" result="drift"/>
      <feGaussianBlur in="drift" stdDeviation="0" result="diffusion"/>
      <feComposite in="diffusion" in2="softMask" operator="in"/>
    </filter></defs>`;
    this.alpha=svg.querySelector('feFuncA')!;this.displacement=svg.querySelector('feDisplacementMap')!;this.diffusion=svg.querySelector('[result="diffusion"]')!;
    this.root.append(svg);this.title.style.filter='url("#welcome-mist")';this.root.dataset.dissolve='mist';
  }

  private readonly enter=()=>{
    if(this.disposed||this.state!=='welcome'||this.arriving)return;
    requestMobileFullscreen();
    this.setState('entering');this.button.disabled=true;this.root.dataset.entering='true';
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration=reduced?240:3000,start=performance.now();
    const tick=(now:number)=>{
      if(this.disposed)return;
      const p=Math.min(1,(now-start)/duration),ease=p*p*(3-2*p);
      this.app.style.setProperty('--opening-blur',`${(20*(1-ease)).toFixed(3)}px`);
      this.shade.style.opacity=String(1-ease);
      this.copy.style.setProperty('--opening-progress',String(ease));
      if(this.alpha&&!reduced){
        this.alpha.setAttribute('intercept',String(1-ease*9));
        this.displacement?.setAttribute('scale',String(ease*12));
        this.diffusion?.setAttribute('stdDeviation',String(ease*3.8));
        // Alpha noise provides the dissolve; a late fade clears the last wisps.
        this.title.style.opacity=String(Math.min(1,(1-p)*5));
      }else this.title.style.opacity=String(1-ease);
      if(p<1)this.frame=requestAnimationFrame(tick);else this.finish();
    };
    this.frame=requestAnimationFrame(tick);
  };

  private finish(){
    this.setState('exploring');this.root.remove();this.alpha=this.diffusion=this.displacement=undefined;
    this.app.style.removeProperty('--opening-blur');delete this.app.dataset.openingBlocked;
    this.app.classList.add('opening-ui-reveal');this.app.inert=false;
    window.dispatchEvent(new Event('exhibition-entered'));
    this.viewport.querySelector<HTMLCanvasElement>('canvas')?.focus({preventScroll:true});
    this.revealTimer=window.setTimeout(()=>{this.app.classList.remove('opening-ui-reveal');},650);
  }
  private setState(state:OpeningState){this.state=state;this.viewport.dataset.openingState=state;document.documentElement.dataset.openingState=state;}
  dispose(){
    this.disposed=true;cancelAnimationFrame(this.frame);clearTimeout(this.revealTimer);this.button.removeEventListener('click',this.enter);this.root.remove();
    delete this.app.dataset.openingBlocked;this.app.style.removeProperty('--opening-blur');this.app.classList.remove('opening-ui-reveal');
  }
}
