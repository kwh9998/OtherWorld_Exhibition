import { fetchAsset } from '../assets/urls';
import { loadAssetTexture } from '../assets/textures';
import { createAssetGLTFLoader, preloadGLTFs } from '../assets/loaders';
import { Group, Mesh, MeshPhysicalMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadTreeRecords } from '../interactions/TreeRecord';

interface Artwork {
  id: string; actor_id: string; name: string; source_mesh: string; url: string; folder: string;
  parent_actor: string | null; slots: {name: string; material: string | null}[]; effective_materials: string[];
  world_transform: {translation: [number,number,number]; rotation: [number,number,number,number]; scale: [number,number,number]};
}
interface Wood {
  name: string; source: string; baseColor: [number,number,number]; roughness: number; metalness: number;
  map: string; normalMap: string; roughnessMap: string; normalScale: [number,number]; limitations: string[];
}

/** Artworks remain independent named actors; geometry is shared only between true instances. */
export async function loadTreeRingArtworks(anisotropy: number,onProgress?:(done:number,total:number)=>void) {
  const treeRecords=await loadTreeRecords();
  const response=await fetchAsset('/models/artworks/tree_rings/manifest.json');
  if(!response.ok)throw new Error(`Artwork manifest returned ${response.status}`);
  const manifest=await response.json() as {version: number; category: string; type: string; objects: Artwork[]; materials: Record<string,Wood>; textures: {bytes:number}[]};
  if(manifest.version!==1||manifest.category!=='artwork'||manifest.type!=='tree-ring'||new Set(manifest.objects.map(o=>o.id)).size!==manifest.objects.length)throw new Error('Invalid artwork manifest');
  const wrapper=new Group();wrapper.name='Tree-ring artworks - original world origin';
  const textures=new Set<Texture>(), materials=new Map<string,MeshPhysicalMaterial>();
  const assets=new Map<string,Awaited<ReturnType<GLTFLoader['loadAsync']>>>();
  const actors=new Map<string,Group>(),loader=createAssetGLTFLoader();
  const prefetched=await preloadGLTFs(loader,manifest.objects.map(o=>o.url),onProgress);
  let triangles=0,meshes=0;
  const texture=async(url:string,color:boolean)=>{
    const t=await loadAssetTexture(url);textures.add(t);
    t.flipY=false;t.colorSpace=color?SRGBColorSpace:NoColorSpace;t.wrapS=t.wrapT=RepeatWrapping;t.anisotropy=anisotropy;return t;
  };
  const dispose=()=>{
    textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());
    assets.forEach(a=>a.scene.traverse(n=>{if(n instanceof Mesh){n.geometry.dispose();for(const m of Array.isArray(n.material)?n.material:[n.material])m.dispose();}}));
  };
  try {
    for(const object of manifest.objects){
      let asset=assets.get(object.url);
      if(!asset){asset=prefetched.get(object.url)!;assets.set(object.url,asset);}
      const actor=new Group();actor.name=object.name;
      actor.userData={category:'artwork',artworkType:'tree-ring',interactionId:object.id,interactionEnabled:false,sourceActor:object.actor_id,sourceComponent:object.id,sourceMesh:object.source_mesh,folder:object.folder,materialSlots:object.slots,effectiveMaterials:object.effective_materials};
      if(!treeRecords[object.id])throw new Error(`Missing tree record: ${object.name}`);
      actor.userData.treeRecord=treeRecords[object.id];
      actor.position.fromArray(object.world_transform.translation);actor.quaternion.fromArray(object.world_transform.rotation);actor.scale.fromArray(object.world_transform.scale);
      const content=asset.scene.clone(true);actor.add(content);
      const nodes:Mesh[]=[];content.traverse(n=>{if(n instanceof Mesh)nodes.push(n);});
      for(const node of nodes){
        // This first artwork batch has exactly one original material slot per asset.
        if(object.slots.length!==1||Array.isArray(node.material))throw new Error(`Unexpected artwork slots: ${object.name}`);
        node.name=object.source_mesh.split('.').at(-1)!;
        const source=object.effective_materials[0]??object.slots[0].material;
        const definition=source?manifest.materials[source]:undefined;
        if(!source||!definition)throw new Error(`Missing artwork material: ${object.name}`);
        let material=materials.get(source);
        if(!material){
          const [map,normalMap,roughnessMap]=await Promise.all([texture(definition.map,true),texture(definition.normalMap,false),texture(definition.roughnessMap,false)]);
          material=new MeshPhysicalMaterial({map,normalMap,roughnessMap,roughness:definition.roughness,metalness:definition.metalness,specularIntensity:0.4});
          material.name=definition.name;material.color.fromArray(definition.baseColor);material.normalScale.fromArray(definition.normalScale);
          material.userData={sourceMaterial:source,limitations:definition.limitations};materials.set(source,material);
        }
        node.material=material;node.castShadow=true;node.receiveShadow=true;node.userData={...node.userData,sourceMaterialSlot:0,sourceMaterial:source};
        triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;meshes++;
      }
      wrapper.add(actor);actors.set(object.actor_id,actor);
    }
    wrapper.updateMatrixWorld(true);
    for(const object of manifest.objects){const parent=object.parent_actor?actors.get(object.parent_actor):undefined;if(parent)parent.attach(actors.get(object.actor_id)!);}
    return {wrapper,statistics:{objects:manifest.objects.length,assets:assets.size,meshes,triangles,materials:materials.size,textures:textures.size,textureBytes:manifest.textures.reduce((s,t)=>s+t.bytes,0)},dispose,disposeTextures:()=>textures.forEach(t=>t.dispose())};
  } catch(error){dispose();throw error;}
}
