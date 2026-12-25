import { defineConfig, type Plugin, type Connect } from 'vite';
import { readFile, writeFile, mkdir, readdir, stat, copyFile, cp } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, dirname, extname } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

/** Unpublished Intro revision: loopback local mode and local build only. */
function localIntro(local:boolean):Plugin{
  let output='dist-local';
  return {name:'local-intro-assets',configResolved(c){output=c.build.outDir;},
    transformIndexHtml(html){return html.replaceAll('/assets/textures/entrance-preview.jpg','/models/local-intro/entrance-preview.jpg');},
    configureServer(server){server.middlewares.use((req,res,next)=>{
      const pathname=new URL(req.url??'/', 'http://localhost').pathname;
      if(!pathname.startsWith('/models/local-intro/'))return next();
      if(!local)return next();
      const name=pathname.slice('/models/local-intro/'.length);
      if(!/^(arch\.glb|left\.glb|right\.glb|forest\.png|main-title\.webp|manifest\.json|entrance-preview\.jpg)$/.test(name)){res.statusCode=404;res.end();return;}
      const type=name.endsWith('.glb')?'model/gltf-binary':name.endsWith('.png')?'image/png':name.endsWith('.jpg')?'image/jpeg':name.endsWith('.webp')?'image/webp':'application/json';
      res.setHeader('Content-Type',type);res.setHeader('Cache-Control','no-store');
      createReadStream(resolve('private/local-intro',name)).on('error',next).pipe(res);
    });},
    async writeBundle(){if(local)await cp(resolve('private/local-intro'),resolve(output,'models/local-intro'),{recursive:true});}
  };
}

/** Saved Unreal scene revisions are served and built only for the private local mode. */
function localUnrealUpdates(local:boolean):Plugin{
  let output='dist-local';
  return {name:'local-unreal-revision-assets',configResolved(c){output=c.build.outDir;},
    configureServer(server){server.middlewares.use((req,res,next)=>{
      const pathname=new URL(req.url??'/', 'http://localhost').pathname;
      if(!pathname.startsWith('/models/local-updates/'))return next();
      const name=pathname.slice('/models/local-updates/'.length);
      if(!local)return next();
      if(!/^[-A-Za-z0-9_]+\.(glb|json|png|webp)$/.test(name)){res.statusCode=404;res.end();return;}
      const type=name.endsWith('.glb')?'model/gltf-binary':name.endsWith('.json')?'application/json':name.endsWith('.webp')?'image/webp':'image/png';
      res.setHeader('Content-Type',type);res.setHeader('Cache-Control','no-store');
      createReadStream(resolve('private/local-updates/runtime',name)).on('error',next).pipe(res);
    });},
    async writeBundle(){if(local)await cp(resolve('private/local-updates/runtime'),resolve(output,'models/local-updates'),{recursive:true});}
  };
}

function audioModes(local:boolean):Plugin{
  let output='dist';
  return {
    name:'exhibition-audio-modes',
    configResolved(config){output=config.build.outDir;},
    async buildStart(){
      const files=await readdir(resolve('public/assets/audio'));
      if(files.some(name=>/\.mp3(?:\.|$)/i.test(name)))throw new Error('Restricted MP3s must stay outside public/.');
    },
    configureServer(server){
      // Only the loopback local-demo server can read the private originals.
      server.middlewares.use((req,res,next)=>{
        let pathname:string;try{pathname=decodeURIComponent(new URL(req.url??'/', 'http://localhost').pathname);}catch{return next();}
        if(!local){
          if(/\.mp3(?:$|\/)/i.test(pathname)){res.statusCode=404;res.end('Audio is unavailable in public mode.');return;}
          return next();
        }
        const base=server.config.base;if(base!=='/'&&pathname.startsWith(base))pathname='/'+pathname.slice(base.length);
        const match=pathname.match(/^\/assets\/audio\/([A-Za-z]+\.mp3)$/);if(!match)return next();
        void readFile(resolve('config/restricted-audio.json'),'utf8').then(async raw=>{
          const allowed=JSON.parse(raw).files as {name:string}[];
          if(!allowed.some(f=>f.name===match[1]))return next();
          const file=resolve('private/audio',match[1]),info=await stat(file);
          const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/),start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),info.size-1):info.size-1;
          if(start>end||start>=info.size){res.writeHead(416,{'Content-Range':`bytes */${info.size}`});res.end();return;}
          res.setHeader('Content-Type','audio/mpeg');res.setHeader('Accept-Ranges','bytes');res.setHeader('Cache-Control','no-store');res.setHeader('Content-Length',end-start+1);
          if(range){res.statusCode=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${info.size}`);}
          if(req.method==='HEAD')res.end();else createReadStream(file,{start,end}).on('error',next).pipe(res);
        }).catch(next);
      });
    },
    async writeBundle(){
      if(local){
        const inventory=JSON.parse(await readFile('config/restricted-audio.json','utf8'));
        const destination=resolve(output,'assets/audio');await mkdir(destination,{recursive:true});
        for(const file of inventory.files)await copyFile(resolve('private/audio',file.name),resolve(destination,file.name));
      }else{
        const relative='models/artworks/tree_rings/tree_records.json',file=resolve(output,relative);
        const records=JSON.parse(await readFile(file,'utf8'));
        for(const record of Object.values(records.records) as {audioUrl?:string}[])delete record.audioUrl;
        const bytes=Buffer.from(JSON.stringify(records,null,2)+'\n');await writeFile(file,bytes);
        // Replace the copied local-development transport metadata too.
        const packed=resolve(output,'optimized/transport',relative+'.br');await mkdir(dirname(packed),{recursive:true});
        await writeFile(packed,brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:11}}));
      }
      await writeFile(resolve(output,'exhibition-build.json'),JSON.stringify({mode:local?'local-demo':'public',localAudio:local}));
    }
  };
}

/** Browsers decode Content-Encoding before Three.js sees the unchanged asset. */
function transferCompression():Plugin{
  let output='dist';
  const middleware=(directory:string,base:string):Connect.NextHandleFunction=>(request,response,next)=>{
    if(request.method!=='GET'||!request.headers['accept-encoding']?.split(',').some(v=>/^br(?:\s*;|$)/.test(v.trim())&&!/q=0(?:\.0*)?(?:\s|;|$)/.test(v)))return next();
    let pathname:string;try{pathname=decodeURIComponent(new URL(request.url??'/', 'http://localhost').pathname);}catch{return next();}
    if(base!=='/'&&pathname.startsWith(base))pathname='/'+pathname.slice(base.length);
    if(!/\.(glb|json|js|css|wasm)$/.test(pathname))return next();
    const root=resolve(directory,'optimized/transport'),file=resolve(root,'.'+pathname+'.br');
    if(!file.startsWith(root+'/')&&!file.startsWith(root+'\\'))return next();
    void stat(file).then(info=>{
      const types:Record<string,string>={'.glb':'model/gltf-binary','.json':'application/json','.js':'application/javascript','.css':'text/css','.wasm':'application/wasm'};
      response.setHeader('Content-Type',types[extname(pathname)]);response.setHeader('Content-Encoding','br');response.setHeader('Vary','Accept-Encoding');
      const tag=`"${info.size.toString(16)}-${Math.trunc(info.mtimeMs).toString(16)}-br"`;
      response.setHeader('ETag',tag);
      if(request.headers['if-none-match']===tag){response.statusCode=304;response.end();return;}
      response.setHeader('Content-Length',info.size);response.setHeader('Cache-Control','no-cache');
      createReadStream(file).on('error',next).pipe(response);
    }).catch(()=>next());
  };
  return {
    name:'exhibition-lossless-transfer',
    configResolved(config){output=config.build.outDir;},
    configureServer(server){server.middlewares.use(middleware('public',server.config.base));},
    configurePreviewServer(server){server.middlewares.use(middleware(output,server.config.base));},
    async closeBundle(){
      const directory=resolve(output,'assets');
      for(const name of await readdir(directory)){
        if(!/\.(js|css|wasm)$/.test(name))continue;
        const bytes=await readFile(resolve(directory,name));
        const packed=brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:11}});
        const file=resolve(output,'optimized/transport/assets',name+'.br');
        await mkdir(dirname(file),{recursive:true});await writeFile(file,packed);
      }
    }
  };
}

export default defineConfig(({command,isPreview,mode})=>{
  if(mode!=='local-demo'&&mode!=='public')throw new Error('Choose --mode local-demo or --mode public. npm run dev is local; npm run build is public.');
  const local=mode==='local-demo';
  return {
  // Actions supplies the actual repository path; local development stays at /.
  base: process.env.VITE_BASE_PATH ?? (command==='build'||isPreview?local?'/':'/OtherWorld_Exhibition/':'/'),
  plugins: [audioModes(local),localIntro(local),localUnrealUpdates(local),transferCompression()],
  build: {outDir:local?'dist-local':'dist',emptyOutDir:true},
  server: { host: '127.0.0.1', port: 5173, strictPort: true, fs:{deny:['.env','.env.*','*.{crt,pem}','**/private/**','**/backups/**','**/dist-local/**']} },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
};});
