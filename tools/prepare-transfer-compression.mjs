// Lossless HTTP transfer sidecars. Existing GLBs and textures are never rewritten.
import fs from 'node:fs/promises';
import path from 'node:path';
import {brotliCompressSync, brotliDecompressSync, constants} from 'node:zlib';
const root=path.resolve('public');
const text=await fs.readFile('src/assets/optimized-models.ts','utf8');
const mapping=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1));
const rows=[],transportModels={};
async function walk(dir){const result=[];for(const entry of await fs.readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())result.push(...await walk(file));else result.push(file);}return result;}
const files=[...await walk(path.join(root,'models')),...await walk(path.join(root,'decoders'))];
for(const file of files){
  if(!/\.(glb|json|wasm|js)$/.test(file))continue;
  const original='/'+path.relative(root,file).replaceAll('\\','/');let url=mapping[original]??original;
  let bytes=await fs.readFile(path.join(root,url));
  let compressed=brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:11}});
  if(original.endsWith('.glb')&&url!==original){
    const source=await fs.readFile(file),alternative=brotliCompressSync(source,{params:{[constants.BROTLI_PARAM_QUALITY]:11}});
    if(alternative.length<compressed.length){
      url='/optimized/transfer-models'+original;transportModels[original]=url;bytes=source;compressed=alternative;
      await fs.mkdir(path.dirname(path.join(root,url)),{recursive:true});await fs.writeFile(path.join(root,url),bytes);
    }
  }
  if(!brotliDecompressSync(compressed).equals(bytes))throw new Error(`Transfer verification failed: ${url}`);
  const output=path.join(root,'optimized/transport',url+'.br');
  await fs.mkdir(path.dirname(output),{recursive:true});await fs.writeFile(output,compressed);
  rows.push({url,sourceBytes:bytes.length,transferBytes:compressed.length,lossless:true});
}
await fs.writeFile('artifacts/transfer_compression.json',JSON.stringify(rows,null,2));
await fs.writeFile('src/assets/transport-models.ts','// Generated lossless payload selection for HTTP Brotli.\nexport const transportModels:Record<string,string>='+JSON.stringify(transportModels,null,2)+';\n');
console.log({files:rows.length,sourceBytes:rows.reduce((s,r)=>s+r.sourceBytes,0),transferBytes:rows.reduce((s,r)=>s+r.transferBytes,0)});
