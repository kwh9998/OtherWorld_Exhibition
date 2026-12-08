export type QualityLevel='low'|'medium'|'high';
export const qualityPresets={
  high:{maxDpr:2,scale:1,ao:24,denoise:16,fog:64,projection:32,sun:4096},
  medium:{maxDpr:1.25,scale:.85,ao:16,denoise:12,fog:40,projection:24,sun:2048},
  low:{maxDpr:1,scale:.7,ao:12,denoise:8,fog:24,projection:16,sun:2048},
};
class GraphicsQuality {
  mode:string;level:QualityLevel='high';private last=0;private intervals:number[]=[];private since=0;private warmup=0;
  constructor(){let saved='auto';try{saved=localStorage.getItem('exhibition-quality')??'auto';}catch{}const q=new URLSearchParams(location.search).get('quality')??saved;this.mode=['auto','high','medium','low'].includes(q)?q:'auto';if(this.mode!=='auto')this.level=this.mode as QualityLevel;}
  get settings(){return qualityPresets[this.level];}
  set(mode:string){if(!['auto','high','medium','low'].includes(mode))return;this.mode=mode;this.intervals=[];this.warmup=0;if(mode!=='auto')this.level=mode as QualityLevel;try{localStorage.setItem('exhibition-quality',mode);}catch{}this.since=performance.now();window.dispatchEvent(new Event('exhibition-quality-change'));}
  sample(time:number,active:boolean){const dt=time-this.last;this.last=time;if(!active||document.hidden||this.mode!=='auto'){this.intervals=[];return;}if(this.warmup++<120||dt<=0)return;this.intervals.push(Math.min(dt,200));if(this.intervals.length<240)return;const ms=this.intervals.reduce((s,x)=>s+x,0)/this.intervals.length;this.intervals=[];if(time-this.since<15000)return;const levels:QualityLevel[]=['low','medium','high'],i=levels.indexOf(this.level);let next=i;if(ms>24&&i>0)next=i-1;else if(ms<17.2&&i<2&&time-this.since>45000)next=i+1;if(next!==i){this.level=levels[next];this.since=time;window.dispatchEvent(new Event('exhibition-quality-change'));}}
}
export const graphicsQuality=new GraphicsQuality();

export function mountQualityControl():()=>void {
  const select=document.createElement('select');select.className='quality-selector';select.setAttribute('aria-label','Graphics quality');
  for(const [value,label] of [['auto','Auto'],['high','High'],['medium','Medium'],['low','Low']]){const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);}
  const sync=()=>{select.value=graphicsQuality.mode;select.options[0].textContent=`Auto (${graphicsQuality.level})`;document.querySelector<HTMLElement>('#viewport')!.dataset.quality=graphicsQuality.level;};
  const change=()=>graphicsQuality.set(select.value);select.addEventListener('change',change);window.addEventListener('exhibition-quality-change',sync);document.querySelector('#app')!.append(select);sync();return()=>{window.removeEventListener('exhibition-quality-change',sync);select.remove();};
}
