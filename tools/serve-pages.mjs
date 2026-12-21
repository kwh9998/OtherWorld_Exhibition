// Deliberately plain static hosting: no Vite middleware, SPA fallback or precompressed sidecars.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root=resolve('dist'),base=process.env.VITE_BASE_PATH??'/OtherWorld_Exhibition/';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.glb':'model/gltf-binary','.wasm':'application/wasm','.ktx2':'image/ktx2','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.mp4':'video/mp4'};
createServer(async(req,res)=>{
  try {
    let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(path===base.slice(0,-1)){res.writeHead(301,{Location:base});res.end();return;}
    if(!path.startsWith(base)){res.writeHead(404);res.end();return;}
    const file=resolve(root,path.slice(base.length)||'index.html');
    if(!file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
    const info=await stat(file);if(!info.isFile())throw new Error('Not a file');
    const headers={'Content-Type':types[extname(file)]??'application/octet-stream','Accept-Ranges':'bytes','Cache-Control':'no-store'};
    const match=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start=match?Number(match[1]):0,end=match&&match[2]?Math.min(Number(match[2]),info.size-1):info.size-1;
    if(start>end||start>=info.size){res.writeHead(416,{'Content-Range':`bytes */${info.size}`});res.end();return;}
    if(match)headers['Content-Range']=`bytes ${start}-${end}/${info.size}`;
    res.writeHead(match?206:200,{...headers,'Content-Length':end-start+1});
    if(req.method==='HEAD')res.end();else createReadStream(file,{start,end}).pipe(res);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(Number(process.env.PORT??4174),'127.0.0.1',()=>console.log(`Plain static production test: http://127.0.0.1:${process.env.PORT??4174}${base}`));
