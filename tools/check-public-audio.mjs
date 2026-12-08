import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const walk=async dir=>(await Promise.all((await readdir(dir,{withFileTypes:true})).map(e=>e.isDirectory()?walk(resolve(dir,e.name)):resolve(dir,e.name)))).flat();
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();

/** Fail closed on the wrong mode, audio bytes (even renamed), or tracked/history copies. */
export async function validatePublicAudio(directory='dist'){
  const root=resolve(directory),failures=[],inventory=JSON.parse(await readFile('config/restricted-audio.json','utf8'));
  const digests=new Set(inventory.files.map(f=>f.sha256)),blobs=new Set(inventory.files.map(f=>f.gitBlobSha1));
  const build=JSON.parse(await readFile(resolve(root,'exhibition-build.json'),'utf8'));
  if(build.mode!=='public'||build.localAudio!==false)failures.push('Only the public mode can be deployed.');
  const files=await walk(root);
  for(const file of files){
    const name=relative(root,file).replaceAll('\\','/'),raw=await readFile(file);
    let bytes=raw;
    if(name.endsWith('.br'))bytes=brotliDecompressSync(raw,{maxOutputLength:64*1024*1024});
    if(name.endsWith('.gz'))bytes=gunzipSync(raw,{maxOutputLength:64*1024*1024});
    if(/\.mp3(?:\.|$)/i.test(name)||digests.has(createHash('sha256').update(bytes).digest('hex'))||bytes.subarray(0,3).toString()==='ID3'||(bytes[0]===255&&(bytes[1]&0xe0)===0xe0))failures.push(`Restricted audio payload: ${name}`);
    if(/\.(json|js|html|css)(?:\.(br|gz))?$/.test(name)&&/\/assets\/audio\/[^\s"'\\]+\.mp3/i.test(bytes.toString('utf8')))failures.push(`Restricted audio URL in public output: ${name}`);
  }
  const index=git('ls-files','--stage').split('\n').filter(Boolean);
  const tracked=index.filter(line=>/\.mp3(?:\.|$)/i.test(line.split('\t')[1])||blobs.has(line.split(' ')[1]));
  if(tracked.length)failures.push('Restricted audio is still in the Git index.');
  const history=git('rev-list','--objects','--all').split('\n').filter(Boolean);
  const historical=history.filter(line=>blobs.has(line.split(' ')[0])||/\.mp3(?:\.|$)/i.test(line.slice(line.indexOf(' ')+1)));
  if(historical.length)failures.push('Restricted audio is reachable from Git history; do not push before history cleanup.');
  for(const file of await walk(resolve('public')))if(/\.mp3(?:\.|$)/i.test(file))failures.push(`MP3 in public source: ${relative(resolve('.'),file)}`);
  const report={generatedAt:new Date().toISOString(),mode:build.mode,filesChecked:files.length,restrictedFiles:inventory.files.length,trackedRestrictedFiles:tracked,historicalRestrictedFiles:historical,failures};
  await mkdir('artifacts',{recursive:true});await writeFile('artifacts/public-audio-validation.json',JSON.stringify(report,null,2));
  if(failures.length)throw new Error(JSON.stringify(report,null,2));
  return report;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{console.log(await validatePublicAudio(process.argv[2]??'dist'));}catch(error){console.error(String(error));process.exitCode=1;}
}
