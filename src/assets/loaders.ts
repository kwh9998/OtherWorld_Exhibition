import { assetUrl } from './urls';
import { LoadingManager } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { optimizedModels } from './optimized-models';
import { transportModels } from './transport-models';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

/** Names, transforms, accessors and topology are retained; only transport bytes change. */
export function createAssetGLTFLoader():GLTFLoader {
  const manager=new LoadingManager();
  manager.setURLModifier(url=>assetUrl(new URLSearchParams(location.search).has('originalAssets')?url:(transportModels[url]??optimizedModels[url]??url)));
  return new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
}

/** Four requests at a time; preserve assembly order and source identities. */
export async function preloadGLTFs(loader:GLTFLoader,urls:string[],onProgress?:(done:number,total:number)=>void):Promise<Map<string,GLTF>> {
  const unique=[...new Set(urls)],cache=new Map<string,GLTF>();let next=0;
  await Promise.all(Array.from({length:Math.min(4,unique.length)},async()=>{
    while(next<unique.length){const url=unique[next++];cache.set(url,await loader.loadAsync(url));onProgress?.(cache.size,unique.length);}
  }));
  return cache;
}
