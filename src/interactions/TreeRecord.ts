import { fetchAsset } from '../assets/urls';
export interface TreeRecord {
  title:string;
  sourceActorName:string;
  species:string|null;
  formerLocation:string|null;
  ageYears:number|null;
  story:string|null;
  isSample?:boolean;
  audioUrl?:string;
}

export async function loadTreeRecords():Promise<Record<string,TreeRecord>> {
  const response=await fetchAsset('/models/artworks/tree_rings/tree_records.json');
  if(!response.ok)throw new Error(`Tree records returned ${response.status}`);
  const data=await response.json() as {version:number;records:Record<string,TreeRecord>};
  if(data.version!==1||!data.records)throw new Error('Invalid tree record file');
  for(const record of Object.values(data.records)){
    if(record.isSample!==undefined&&typeof record.isSample!=='boolean')throw new Error('Invalid tree sample flag');
    if(record.audioUrl!==undefined&&(typeof record.audioUrl!=='string'||!record.audioUrl.startsWith('/assets/audio/')))throw new Error('Invalid tree audio URL');
    if(typeof record.title!=='string'||!record.title.trim()||typeof record.sourceActorName!=='string')throw new Error('Invalid tree record identity');
    for(const field of ['species','formerLocation','story'] as const)if(record[field]!==null&&typeof record[field]!=='string')throw new Error(`Invalid tree ${field}`);
    if(record.ageYears!==null&&(!Number.isFinite(record.ageYears)||record.ageYears<0))throw new Error('Invalid tree age');
  }
  return data.records;
}

export function appendTreeFacts(container:HTMLElement,record:TreeRecord|undefined,speciesInTitle=false):void {
  if(record?.isSample){const note=document.createElement('p');note.className='tree-sample-note';note.textContent='Sample information — fictional details for testing.';container.append(note);}
  const facts=document.createElement('dl');facts.className='tree-facts';
  const rows:[string,string|number|null|undefined][]=[...(!speciesInTitle?[['Tree species',record?.species] as [string,string|undefined|null]]:[]),['Where it lived',record?.formerLocation],['Age',record?.ageYears===null||record?.ageYears===undefined?null:`${record.ageYears} years`]];
  for(const [label,value] of rows){const row=document.createElement('div'),term=document.createElement('dt'),definition=document.createElement('dd');term.textContent=label;definition.textContent=value===null||value===undefined||value===''?'Not yet documented':String(value);row.append(term,definition);facts.append(row);}
  container.append(facts);
  if(record?.story){const story=document.createElement('p');story.className='tree-story';story.textContent=record.story;container.append(story);}
}
