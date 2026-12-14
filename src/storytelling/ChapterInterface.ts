import type { Chapter } from './chapters';

/** Non-modal editorial UI. It owns DOM/transitions, never the scene or camera. */
export class ChapterInterface {
  readonly element=document.createElement('div');
  private readonly indicator=document.createElement('section');
  private readonly prompt=document.createElement('p');
  private readonly button=document.createElement('button');
  private readonly panel=document.createElement('aside');
  private readonly title=document.createElement('h2');
  private readonly kicker=document.createElement('p');
  private readonly body=document.createElement('div');
  private readonly closeButton=document.createElement('button');
  private chapter?:Chapter;
  private opened=false;
  private focusBefore?:HTMLElement;
  private closeTimer?:ReturnType<typeof setTimeout>;
  constructor(parent:HTMLElement,private readonly onReadingChange:(open:boolean)=>void){
    this.element.className='chapter-interface';
    this.indicator.className='chapter-indicator';this.indicator.hidden=true;
    this.indicator.setAttribute('aria-live','polite');this.indicator.setAttribute('aria-atomic','true');
    this.prompt.className='chapter-action-prompt';this.prompt.hidden=true;this.prompt.setAttribute('role','status');
    this.button.className='design-insights-button';this.button.type='button';this.button.hidden=true;
    // A small architectural layers icon; no external image/font/dependency.
    this.button.innerHTML='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg><span>Design Insights</span>';
    this.button.setAttribute('aria-controls','design-insights');this.button.setAttribute('aria-expanded','false');
    this.button.addEventListener('click',this.toggle);
    this.panel.id='design-insights';this.panel.className='design-insights-panel';this.panel.hidden=true;this.panel.inert=true;
    this.panel.setAttribute('role','dialog');this.panel.setAttribute('aria-modal','false');this.panel.setAttribute('aria-labelledby','design-insights-title');
    this.kicker.className='insights-kicker';this.title.id='design-insights-title';this.title.tabIndex=-1;
    this.closeButton.className='insights-close';this.closeButton.type='button';this.closeButton.setAttribute('aria-label','Close Design Insights');this.closeButton.textContent='×';this.closeButton.addEventListener('click',this.onClose);
    const header=document.createElement('header');header.className='insights-header';header.append(this.kicker,this.title,this.closeButton);
    this.body.className='insights-copy';this.panel.append(header,this.body);
    this.element.append(this.indicator,this.prompt,this.button,this.panel);parent.append(this.element);
    for(const event of ['pointerdown','pointerup','pointermove','click','wheel'])this.element.addEventListener(event,this.stopPropagation);
    window.addEventListener('keydown',this.onKey,true);
    window.addEventListener('exhibition-navigation-help',this.onNavigationHelp);
  }
  get isOpen(){return this.opened;}
  setChapter(chapter:Chapter|undefined,_introduce:boolean){
    this.chapter=chapter;this.button.hidden=!chapter;this.indicator.hidden=!chapter;
    this.prompt.hidden=true;this.prompt.textContent=chapter?.prompt??'';
    if(!chapter){this.close();return;}
    const label=document.createElement('p'),name=document.createElement('h2'),line=document.createElement('p'),progress=document.createElement('div');
    label.className='chapter-card-number';label.textContent=`Chapter ${chapter.number} / 04`;
    name.textContent=chapter.name;line.className='chapter-card-line';line.textContent=chapter.introduction;
    progress.className='chapter-progress';progress.setAttribute('aria-hidden','true');
    for(let number=1;number<=4;number++){
      const mark=document.createElement('span');mark.classList.toggle('is-current',number===Number(chapter.number));progress.append(mark);
    }
    this.indicator.replaceChildren(label,name,line,progress);
    this.kicker.textContent=`Chapter ${chapter.number} / 04 · Design Insights`;
    this.title.textContent=chapter.name;
    this.body.replaceChildren();
    const artwork=document.createElement('p');artwork.className='insights-artwork';
    const work=document.createElement('span'),artist=document.createElement('span');work.textContent=chapter.artwork;artist.textContent=chapter.artist;artwork.append(work,artist);this.body.append(artwork);
    const facts=document.createElement('dl');facts.className='insights-facts';
    for(const [label,value] of [['Spatial design principle',chapter.principle],['Floor and location',chapter.location]]){const row=document.createElement('div'),term=document.createElement('dt'),detail=document.createElement('dd');term.textContent=label;detail.textContent=value;row.append(term,detail);facts.append(row);}
    this.body.append(facts);
    const sections:[string,string][]=[['Why this space?',chapter.space],['Why this arrangement?',chapter.arrangement]];
    if(chapter.atmosphere)sections.push(['Lighting & Atmosphere',chapter.atmosphere]);
    sections.push(['Intended experience',chapter.experience]);
    for(const [heading,text] of sections){
      const section=document.createElement('section'),h=document.createElement('h3'),p=document.createElement('p');h.textContent=heading;p.textContent=text;section.append(h,p);this.body.append(section);
    }
    this.panel.scrollTop=0;
  }

  setPromptVisible(visible:boolean){
    const hidden=!visible||!this.chapter?.prompt;
    if(this.prompt.hidden!==hidden)this.prompt.hidden=hidden;
  }

  private readonly toggle=()=>{if(this.opened)this.close();else this.open();};
  private readonly onClose=()=>this.close();
  private readonly onNavigationHelp=()=>this.close(false);
  private open(){
    if(!this.chapter||this.opened)return;
    clearTimeout(this.closeTimer);this.opened=true;this.focusBefore=document.activeElement instanceof HTMLElement?document.activeElement:undefined;
    this.onReadingChange(true);this.panel.hidden=false;this.panel.inert=false;this.panel.removeAttribute('aria-hidden');
    void this.panel.offsetWidth;this.panel.classList.add('is-open');this.button.setAttribute('aria-expanded','true');this.title.focus({preventScroll:true});
  }
  close(restoreFocus=true){
    if(!this.opened)return;
    this.opened=false;this.panel.classList.remove('is-open');this.panel.inert=true;this.panel.setAttribute('aria-hidden','true');this.button.setAttribute('aria-expanded','false');this.onReadingChange(false);
    clearTimeout(this.closeTimer);this.closeTimer=setTimeout(()=>{this.panel.hidden=true;},360);
    if(restoreFocus){
      const previous=this.focusBefore?.isConnected&&this.focusBefore.getClientRects().length?this.focusBefore:undefined;
      const target=!this.button.hidden?this.button:previous??document.querySelector<HTMLElement>('#viewport > canvas');target?.focus({preventScroll:true});
    }
  }
  private readonly onKey=(event:KeyboardEvent)=>{
    if(!this.opened||event.code!=='Escape')return;
    event.preventDefault();event.stopImmediatePropagation();this.close();
  };
  private readonly stopPropagation=(event:Event)=>event.stopPropagation();
  dispose(){
    this.close(false);clearTimeout(this.closeTimer);
    window.removeEventListener('keydown',this.onKey,true);this.element.remove();
    window.removeEventListener('exhibition-navigation-help',this.onNavigationHelp);
  }
}
