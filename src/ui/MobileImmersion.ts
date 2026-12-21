/** Browser chrome is controlled by the browser. Request fullscreen during the
 * entry tap where available; Home Screen display mode covers Safari instead. */
type WebKitDocument = Document & {webkitFullscreenEnabled?:boolean;webkitFullscreenElement?:Element;webkitExitFullscreen?:()=>void};
type WebKitElement = HTMLElement & {webkitRequestFullscreen?:()=>void};
export const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;
const fullscreenElement=()=>document.fullscreenElement||(document as WebKitDocument).webkitFullscreenElement;
const supported=()=>!!((document.fullscreenEnabled&&document.documentElement.requestFullscreen)||((document as WebKitDocument).webkitFullscreenEnabled&&(document.documentElement as WebKitElement).webkitRequestFullscreen));
export function mobileImmersionHint():string|undefined {
  if(!matchMedia('(pointer: coarse)').matches||isStandalone()||supported())return;
  const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  return apple?'For a full-screen visit: Share > Add to Home Screen, then open the new icon.':'For a full-screen visit, add this exhibition to your Home Screen from the browser menu and open its icon.';
}
export function requestMobileFullscreen():void {
  if(!matchMedia('(pointer: coarse)').matches||isStandalone()||fullscreenElement()||!supported())return;
  try {
    const root=document.documentElement as WebKitElement;
    if(document.fullscreenEnabled&&root.requestFullscreen)void root.requestFullscreen({navigationUI:'hide'}).catch(()=>window.dispatchEvent(new Event('exhibition-fullscreen-unavailable')));
    else root.webkitRequestFullscreen?.();
  }catch{window.dispatchEvent(new Event('exhibition-fullscreen-unavailable'));}
}
export class MobileImmersion {
  private readonly section=document.createElement('div');
  private readonly button=document.createElement('button');
  private readonly note=document.createElement('p');
  constructor(){
    if(!matchMedia('(pointer: coarse)').matches)return;
    this.section.className='guide-immersion';this.button.type='button';this.button.className='guide-fullscreen glass-control';
    this.note.className='guide-immersion-note';this.note.setAttribute('role','status');
    this.section.append(this.button,this.note);document.querySelector('.navigation-guide-panel')?.append(this.section);
    window.addEventListener('exhibition-fullscreen-unavailable',this.onUnavailable);
    this.button.addEventListener('click',this.toggle);document.addEventListener('fullscreenchange',this.sync);document.addEventListener('webkitfullscreenchange',this.sync);this.sync();
  }
  private readonly toggle=()=>{
    if(fullscreenElement()){
      if(document.exitFullscreen)void document.exitFullscreen().catch(()=>{});else (document as WebKitDocument).webkitExitFullscreen?.();
    }else requestMobileFullscreen();
  };
  private readonly onUnavailable=()=>{
    this.note.textContent='Fullscreen was unavailable. Add this exhibition to your Home Screen from the browser menu and open its icon.';this.note.hidden=false;
  };
  private readonly sync=()=>{
    this.section.hidden=isStandalone()&&!fullscreenElement();this.button.hidden=!supported();
    this.button.textContent=fullscreenElement()?'Exit fullscreen':'Enter fullscreen';
    this.note.textContent=mobileImmersionHint()??'';this.note.hidden=!this.note.textContent;
  };
  dispose(){window.removeEventListener('exhibition-fullscreen-unavailable',this.onUnavailable);this.button.removeEventListener('click',this.toggle);document.removeEventListener('fullscreenchange',this.sync);document.removeEventListener('webkitfullscreenchange',this.sync);this.section.remove();}
}
