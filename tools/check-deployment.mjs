import { readFile, readdir, stat, mkdir, writeFile } from 'node:fs/promises';
import { resolve, relative, dirname, extname } from 'node:path';
import { validatePublicAudio } from './check-public-audio.mjs';
await validatePublicAudio('dist');
const walk=async dir=>(await Promise.all((await readdir(dir,{withFileTypes:true})).map(e=>e.isDirectory()?walk(resolve(dir,e.name)):resolve(dir,e.name)))).flat();
const root=resolve('dist'),files=await walk(root),failures=[],references=new Set();
const inventory=await Promise.all(files.map(async file=>({path:relative(root,file).replaceAll('\\','/'),bytes:(await stat(file)).size})));
const exact=new Set(inventory.map(f=>f.path));
const check=url=>{
  if(!/^\/(assets|models|optimized|decoders)\//.test(url))return;
  references.add(url);if(!exact.has(decodeURIComponent(url.slice(1))))failures.push(`Missing or case-mismatched asset: ${url}`);
};
const visit=value=>{if(typeof value==='string')check(value);else if(value&&typeof value==='object')Object.values(value).forEach(visit);};
for(const file of files){
  if(extname(file)==='.json')visit(JSON.parse(await readFile(file,'utf8')));
  if(extname(file)==='.glb'){
    const data=await readFile(file);
    if(data.readUInt32LE(0)!==0x46546c67||data.readUInt32LE(4)!==2||data.readUInt32LE(8)!==data.length)failures.push(`Invalid GLB header: ${file}`);
    const json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString('utf8').trim());
    for(const item of [...json.buffers??[],...json.images??[]])if(item.uri&&!item.uri.startsWith('data:')){
      const target=relative(root,resolve(dirname(file),decodeURIComponent(item.uri))).replaceAll('\\','/');
      if(!exact.has(target))failures.push(`Missing GLB dependency: ${target}`);
    }
  }
}
for(const file of await walk(resolve('src'))){
  const source=await readFile(file,'utf8');
  for(const match of source.matchAll(/["'`](\/(?:assets|models|optimized|decoders)\/[^"'`\s]+)["'`]/g))if(!match[1].endsWith('/'))check(match[1]);
}
const total=inventory.reduce((s,f)=>s+f.bytes,0);
for(const f of inventory){if(f.bytes>100*1024*1024)failures.push(`Over GitHub 100 MiB file limit: ${f.path}`);if(/\.(env|pem|key|pfx)$|(?:^|\/)(?:backups|node_modules|\.git)\//i.test(f.path))failures.push(`Private/development file in dist: ${f.path}`);}
if(total>=1_000_000_000)failures.push('Site reaches the conservative 1 GB Pages budget');
const groups={};for(const f of inventory){const ext=extname(f.path)||'(none)';const group=groups[ext]??={files:0,bytes:0};group.files++;group.bytes+=f.bytes;}
const report={generatedAt:new Date().toISOString(),bytes:total,files:files.length,checkedAssetReferences:references.size,groups,largest:[...inventory].sort((a,b)=>b.bytes-a.bytes).slice(0,25),failures,inventory};
await mkdir('artifacts',{recursive:true});await writeFile('artifacts/deployment-inventory.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,inventory:undefined},null,2));
if(failures.length)process.exitCode=1;
