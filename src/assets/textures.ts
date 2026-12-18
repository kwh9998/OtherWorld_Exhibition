import { assetUrl } from './urls';
import { Box3, Frustum, Matrix4, Mesh, Texture, TextureLoader, type Camera, type Object3D, type WebGLRenderer } from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { optimizedTextures } from './optimized-textures';
import { startupTextures } from './startup-textures';
import { clearAssetPreloads } from './loaders';

let compressed:KTX2Loader|undefined;
const originals=new Set<Texture>();
const fullTextures=new Map<string,Promise<Texture>>();
let disposed=false;
export function configureTextureLoading(renderer:WebGLRenderer):void {
  disposed=false;
  compressed??=new KTX2Loader().setTranscoderPath(assetUrl('/decoders/basis/')).setWorkerLimit(2).detectSupport(renderer);
}
export function disposeTextureLoading():void {disposed=true;clearAssetPreloads();for(const promise of fullTextures.values())void promise.then(t=>t.dispose());fullTextures.clear();originals.clear();compressed?.dispose();compressed=undefined;}
export async function loadAssetTexture(url:string):Promise<Texture> {
  const startup=startupTextures[url];
  if(startup&&!new URLSearchParams(location.search).has('originalAssets')&&!new URLSearchParams(location.search).has('fullTextures')){
    const texture=await loadTexture(startup.preview);
    texture.userData.streamSource=url;texture.userData.streamFull=startup.initialFull??false;originals.add(texture);return texture;
  }
  const optimized=optimizedTextures[url];
  if(compressed&&optimized&&!new URLSearchParams(location.search).has('originalAssets')){
    try{return await compressed.loadAsync(assetUrl(optimized));}catch(error){console.warn('Compressed texture fallback:',url,error);}
  }
  return new TextureLoader().loadAsync(assetUrl(url));
}

async function loadTexture(url:string):Promise<Texture>{
  if(url.endsWith('.ktx2')&&compressed)return compressed.loadAsync(assetUrl(url));
  return new TextureLoader().loadAsync(assetUrl(url));
}

/** Keep sampler identities and all authored UV transforms, including shader uniforms. */
function promote(texture:Texture,full:Texture):void{
  if(texture.userData.streamFull)return;
  const settings={name:texture.name,userData:{...texture.userData,streamFull:true},
    colorSpace:texture.colorSpace,flipY:texture.flipY,wrapS:texture.wrapS,wrapT:texture.wrapT,
    anisotropy:texture.anisotropy,matrixAutoUpdate:texture.matrixAutoUpdate,rotation:texture.rotation,
    repeat:texture.repeat.clone(),offset:texture.offset.clone(),center:texture.center.clone(),matrix:texture.matrix.clone()};
  texture.dispose();texture.copy(full);Object.assign(texture,settings);texture.needsUpdate=true;
}

/** Two detail requests at a time. Entrance prints already use their full originals;
 * subsequent detail is requested only after the camera or artwork selection changes. */
export async function refineVisibleTextures(scene:Object3D,camera:Camera,initial=false,focus?:Object3D):Promise<Object3D[]> {
  if(disposed)return [];
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const references=new Map<string,Set<Texture>>(),candidates=new Map<string,number>(),affected=new Set<Object3D>();
  const remember=(texture:Texture)=>{const url=texture.userData.streamSource as string|undefined;if(!url)return;let set=references.get(url);if(!set)references.set(url,set=new Set());set.add(texture);};
  originals.forEach(remember);
  scene.traverse(node=>{
    if(!(node instanceof Mesh))return;
    const materials=[...(Array.isArray(node.material)?node.material:[node.material]),node.customDepthMaterial,node.customDistanceMaterial];
    const textures=new Set<Texture>();for(const material of materials)if(material)for(const value of [...Object.values(material),...(material.userData.streamTextures??[])])if(value instanceof Texture){remember(value);textures.add(value);}
    // Source meshes, retained for collision, give more precise bounds than a render batch.
    if(node.userData.renderBatch===true)return;
    const box=new Box3().setFromObject(node),distance=box.distanceToPoint(camera.position);
    const focused=focus&&(node===focus||isInside(node,focus));
    const printed=materials.some(m=>m?.userData.kind==='sheer');
    if(!focused&&(distance>24||(!frustum.intersectsBox(box)&&!(initial&&printed&&distance<12))))return;
    for(const texture of textures){const url=texture.userData.streamSource as string|undefined;if(url&&!texture.userData.streamFull)candidates.set(url,Math.min(candidates.get(url)??Infinity,focused?-100:distance-(printed?50:0)));}
  });
  let allowance=0;
  const urls=[...candidates].sort((a,b)=>a[1]-b[1]).map(([url])=>url).filter(url=>{
    if(fullTextures.has(url))return true;
    if(initial){if(startupTextures[url].bytes>allowance)return false;allowance-=startupTextures[url].bytes;}
    return true;
  });
  let next=0;
  await Promise.all(Array.from({length:Math.min(2,urls.length)},async()=>{
    while(next<urls.length&&!disposed){const url=urls[next++];try{
      let promise=fullTextures.get(url);if(!promise){promise=loadTexture(startupTextures[url].full);fullTextures.set(url,promise);}
      const full=await promise;if(disposed){full.dispose();return;}
      for(const texture of references.get(url)??[])promote(texture,full);
      scene.traverse(node=>{if(node instanceof Mesh){const mats=Array.isArray(node.material)?node.material:[node.material];if(mats.some(m=>[...Object.values(m),...(m.userData.streamTextures??[])].some(t=>t instanceof Texture&&t.userData.streamSource===url)))affected.add(node);}});
    }catch(error){fullTextures.delete(url);console.warn('Texture detail unavailable; keeping preview.',url,error);}}
  }));
  return [...affected];
}
function isInside(node:Object3D,parent:Object3D):boolean{for(let p=node.parent;p;p=p.parent)if(p===parent)return true;return false;}
