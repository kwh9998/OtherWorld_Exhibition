import { mkdtemp, mkdir, writeFile, readFile, copyFile, rm } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { validatePublicAudio } from './check-public-audio.mjs';
const parent=resolve('artifacts');await mkdir(parent,{recursive:true});
const cases=[];
async function rejects(label,prepare,expected){
  const folder=await mkdtemp(resolve(parent,'audio-guard-'));
  if(!folder.startsWith(parent+sep))throw new Error('Unsafe fixture directory');
  try{
    await writeFile(resolve(folder,'exhibition-build.json'),JSON.stringify({mode:'public',localAudio:false}));
    await prepare(folder);
    try{await validatePublicAudio(folder);}catch(error){
      if(!String(error).includes(expected))throw error;
      cases.push({label,rejected:true});return;
    }
    throw new Error(`Guard did not reject ${label}`);
  }finally{await rm(folder,{recursive:true,force:true});}
}
await rejects('MP3 renamed as .bin',f=>copyFile('private/audio/Acer.mp3',resolve(f,'renamed.bin')),'Restricted audio payload');
await rejects('Local build marker',f=>writeFile(resolve(f,'exhibition-build.json'),JSON.stringify({mode:'local-demo',localAudio:true})),'Only the public mode');
await rejects('MP3 URLs in Brotli metadata',async f=>writeFile(resolve(f,'records.json.br'),brotliCompressSync(await readFile('public/models/artworks/tree_rings/tree_records.json'))),'Restricted audio URL');
const publicBuild=await validatePublicAudio('dist');
console.log(JSON.stringify({cases,publicBuild},null,2));
await writeFile('artifacts/audio-guard-tests.json',JSON.stringify({cases,publicBuild},null,2));
