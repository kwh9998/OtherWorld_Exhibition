import { assetUrl } from '../assets/urls';
import { BANDCAMP_ALBUM, LOCAL_AUDIO } from '../assets/audioPolicy';
/** One narration channel: popup dismissal and changing trees stop playback. */
export class TreeNarration {
  private readonly root=document.createElement('section');
  private readonly audio=LOCAL_AUDIO?document.createElement('audio'):undefined;
  private readonly play=document.createElement('button');
  private readonly stopButton=document.createElement('button');
  private readonly status=document.createElement('p');
  private readonly progress=document.createElement('span');
  private readonly seek=document.createElement('input');
  private request=0;
  private label='Tree';
  constructor(){
    this.root.className='tree-narration';this.root.setAttribute('aria-label','Tree audio');
    this.root.dataset.audioMode=LOCAL_AUDIO?'local':'public';
    this.play.type=this.stopButton.type='button';this.play.textContent='Play audio';this.stopButton.textContent='Stop audio';
    this.play.setAttribute('aria-label','Play audio');this.stopButton.setAttribute('aria-label','Stop audio');
    this.play.className='narration-play';this.stopButton.className='narration-stop';this.stopButton.disabled=true;
    this.seek.type='range';this.seek.min='0';this.seek.max='0';this.seek.step='.1';this.seek.value='0';this.seek.disabled=true;this.seek.setAttribute('aria-label','Seek audio');
    this.status.className='narration-status';this.status.setAttribute('role','status');
    this.progress.className='narration-progress';
    this.play.addEventListener('click',()=>{void this.toggle();});this.stopButton.addEventListener('click',()=>this.stop());
    if(this.audio){
      const audio=this.audio;audio.preload='none';audio.hidden=true;
      this.seek.addEventListener('input',()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(this.seek.value);});
      audio.addEventListener('play',()=>{this.play.textContent='Pause audio';this.play.setAttribute('aria-label','Pause audio');this.play.dataset.playing='true';this.stopButton.disabled=false;this.status.textContent=`Playing ${this.label}`;});
      audio.addEventListener('pause',()=>{this.play.textContent='Play audio';this.play.setAttribute('aria-label','Play audio');this.play.dataset.playing='false';if(audio.currentTime>0&&!audio.ended)this.status.textContent='Audio paused';});
      audio.addEventListener('ended',()=>{this.play.textContent='Play audio';this.status.textContent='Audio finished';});
      audio.addEventListener('error',()=>{this.root.dataset.state='error';this.play.textContent='Play audio';this.status.textContent='Audio could not be loaded. Please try again.';});
      const update=()=>{this.progress.textContent=`${this.time(audio.currentTime)} / ${this.time(audio.duration)}`;this.seek.disabled=!Number.isFinite(audio.duration);this.seek.max=String(Number.isFinite(audio.duration)?audio.duration:0);this.seek.value=String(audio.currentTime);this.seek.setAttribute('aria-valuetext',this.time(audio.currentTime));};
      audio.addEventListener('timeupdate',update);audio.addEventListener('loadedmetadata',update);
    }else{
      // Reserve the same layout space; the existing Play button and CSS are unchanged.
      for(const element of [this.progress,this.seek]){element.style.visibility='hidden';element.setAttribute('aria-hidden','true');}
      this.progress.textContent='0:00 / --:--';this.seek.disabled=true;this.seek.tabIndex=-1;
      this.status.textContent='Opens the album on Bandcamp in a new tab.';
    }
    const controls=document.createElement('div');controls.className='narration-controls';controls.append(this.play,this.stopButton,this.progress,this.seek);this.root.append(controls,this.status);if(this.audio)this.root.append(this.audio);
  }
  attach(container:HTMLElement,url:string|undefined,label='Tree'):void {
    this.label=label;this.root.setAttribute('aria-label',`${label} audio`);
    if(this.audio&&url){url=assetUrl(url);if(this.audio.getAttribute('src')!==url){this.stop();this.audio.src=url;this.audio.load();}}
    container.append(this.root);
  }
  private time(value:number):string {if(!Number.isFinite(value))return '--:--';return `${Math.floor(value/60)}:${String(Math.floor(value%60)).padStart(2,'0')}`;}
  private async toggle():Promise<void>{
    if(!this.audio){window.open(BANDCAMP_ALBUM,'_blank','noopener,noreferrer');return;}
    if(!this.audio.paused){this.audio.pause();return;}
    const request=++this.request;this.root.dataset.state='loading';this.status.textContent='Loading audio...';
    try{await this.audio.play();if(request===this.request)this.root.dataset.state='playing';}catch{if(request===this.request){this.root.dataset.state='error';this.status.textContent='Audio could not start. Press Play audio to try again.';}}
  }
  stop():void {if(!this.audio)return;this.request++;this.audio.pause();this.audio.currentTime=0;this.play.textContent='Play audio';this.play.setAttribute('aria-label','Play audio');this.play.dataset.playing='false';this.stopButton.disabled=true;this.seek.value='0';this.status.textContent='Press Play audio to listen.';this.progress.textContent=`0:00 / ${this.time(this.audio.duration)}`;}
  dispose():void {this.stop();this.audio?.removeAttribute('src');this.audio?.load();this.root.remove();}
}
