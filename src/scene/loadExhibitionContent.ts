import { fetchAsset } from '../assets/urls';
import { createAssetGLTFLoader, preloadGLTFs } from '../assets/loaders';
import { Box3, CubeCamera, Group, HalfFloatType, InstancedMesh, Matrix4, Mesh, PMREMGenerator, Quaternion, Vector3, WebGLCubeRenderTarget, type Scene, type WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ContentMaterials, type ContentMaterialDefinition } from '../materials/ContentMaterials';

export interface SourceTransform {translation:[number,number,number];rotation:[number,number,number,number];scale:[number,number,number]}
interface ContentObject {id:string;actor_id:string;name:string;component_name?:string;folder:string;source_mesh:string;url:string;category:string;parent_actor:string|null;world_transform:SourceTransform;instances?:SourceTransform[];slots:{name:string;material:string|null}[];effective_materials:(string|null)[]}
export interface ContentManifest {version:number;category:string;objects:ContentObject[];materials:Record<string,ContentMaterialDefinition>;textures:{bytes:number}[];mediaSources:unknown[];projectionReceivers:string[]}
export function sourceMatrix(t:SourceTransform){return new Matrix4().compose(new Vector3().fromArray(t.translation),new Quaternion().fromArray(t.rotation),new Vector3().fromArray(t.scale));}

export async function loadExhibitionContent(anisotropy:number,onProgress?:(text:string)=>void,onAssets?:(done:number,total:number)=>void,forestIntro=false){
 const response=await fetchAsset('/models/content/manifest.json');if(!response.ok)throw new Error(`Content manifest returned ${response.status}`);
 const manifest=await response.json() as ContentManifest;
 if(manifest.version!==1||manifest.category!=='exhibition-content'||new Set(manifest.objects.map(o=>o.id)).size!==manifest.objects.length)throw new Error('Invalid exhibition content manifest');
 const wrapper=new Group();wrapper.name='Exhibition content - source world origin';
 const solids=new Group();solids.name='Furniture collision sources';
 // The shared forest treatment replaces these prints before the first render.
 // Keep the source manifest intact, including the fallback without that treatment.
 const definitions={...manifest.materials};
 if(forestIntro)for(const o of manifest.objects)if(o.name.startsWith('Hanging cloth - '))for(const path of o.effective_materials){
  if(!path)continue;
  const d=definitions[path];if(d?.kind==='sheer')definitions[path]={...d,map:undefined};
 }
 const materials=await ContentMaterials.create(definitions,anisotropy),loader=createAssetGLTFLoader();
 const assets=new Map<string,Awaited<ReturnType<GLTFLoader['loadAsync']>>>(),actors=new Map<string,Group>();
 let meshes=0,triangles=0,instances=0;
 let reflection:ReturnType<PMREMGenerator['fromCubemap']>|undefined;
 const [prefetched]=await Promise.all([
  preloadGLTFs(loader,manifest.objects.map(o=>o.url),onAssets),
  materials.preload(manifest.objects.flatMap(o=>o.effective_materials)),
 ]);
 const dispose=()=>{materials.dispose();reflection?.dispose();};
 try{
  for(let i=0;i<manifest.objects.length;i++){
   const o=manifest.objects[i];onProgress?.(`Loading exhibition content ${i+1}/${manifest.objects.length}...`);
   let asset=assets.get(o.url);
   if(!asset){
    asset=prefetched.get(o.url)!;asset.scene.updateMatrixWorld(true);
    asset.scene.traverse(n=>{if(n instanceof Mesh){const material=Array.isArray(n.material)?n.material[0]:n.material;const association=asset!.parser.associations.get(n);const primitive=association?.meshes!==undefined&&association.primitives!==undefined?asset!.parser.json.meshes[association.meshes].primitives[association.primitives]:undefined;n.userData.sourceMaterialSlot=Number(material.name.match(/_Slot_(\d+)$/)?.[1]??primitive?.material??0);}});assets.set(o.url,asset);
   }
   const actor=new Group();actor.name=o.name;actor.userData={sourceActor:o.actor_id,sourceComponent:o.id,sourceMesh:o.source_mesh,folder:o.folder,category:o.category,materialSlots:o.slots,worldTransform:o.world_transform,instanceTransforms:o.instances};
   if(o.instances){
    const sourceNodes:Mesh[]=[];asset.scene.traverse(n=>{if(n instanceof Mesh)sourceNodes.push(n);});
    for(const node of sourceNodes){
     const slot=node.userData.sourceMaterialSlot as number,source=o.effective_materials[slot]??o.slots[slot]?.material??null;
     const material=await materials.get(source),mesh=new InstancedMesh(node.geometry,material,o.instances.length);
     mesh.name=o.component_name??o.name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData={sourceMaterial:source,sourceMaterialSlot:slot};
     o.instances.forEach((t,j)=>mesh.setMatrixAt(j,sourceMatrix(t).multiply(node.matrixWorld)));
     mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();actor.add(mesh);meshes++;triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3*o.instances.length;
    }
    instances+=o.instances.length;
   }else{
    actor.position.fromArray(o.world_transform.translation);actor.quaternion.fromArray(o.world_transform.rotation);actor.scale.fromArray(o.world_transform.scale);
    const content=asset.scene.clone(true);actor.add(content);const nodes:Mesh[]=[];content.traverse(n=>{if(n instanceof Mesh)nodes.push(n);});
    for(const node of nodes){
     const slot=node.userData.sourceMaterialSlot as number;if(slot>=o.slots.length)throw new Error(`Invalid material slot ${o.name}:${slot}`);
     const source=o.effective_materials[slot]??o.slots[slot]?.material??null;
     node.material=await materials.get(source);node.castShadow=o.category!=='water';node.receiveShadow=true;node.userData={...node.userData,sourceMaterial:source};
     const shadows=source?materials.shadows(source):undefined;if(shadows){node.customDepthMaterial=shadows.depth;node.customDistanceMaterial=shadows.distance;}
     meshes++;triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;
    }
   }
   wrapper.add(actor);actors.set(o.actor_id,actor);
  }
  wrapper.updateMatrixWorld(true);
  for(const o of manifest.objects){if(o.parent_actor&&actors.has(o.parent_actor))actors.get(o.parent_actor)!.attach(actors.get(o.actor_id)!);}
  for(const actor of wrapper.children){if(actor.userData.category==='furniture'&&!/^(Rectangle|Display)/.test(actor.name))solids.add(actor.clone(true));}
  solids.updateMatrixWorld(true);
  const statistics={components:manifest.objects.length,uniqueAssets:assets.size,meshSections:meshes,vegetationInstances:instances,placedTriangles:triangles,textureFiles:manifest.textures.length,textureBytes:manifest.textures.reduce((s,t)=>s+t.bytes,0)};
  return {wrapper,solids,materials,manifest,statistics,dispose,update:(seconds:number)=>{materials.time.value=seconds;},
   captureWaterReflection:(scene:Scene,renderer:WebGLRenderer)=>{
    const water=wrapper.children.find(o=>o.name==='Water gallery - algae pond');if(!water||!materials.waterMaterials.length)return;
    const box=new Box3().setFromObject(water),at=box.getCenter(new Vector3());at.y+=1.2;
    const hidden=wrapper.children.filter(o=>o.userData.category==='water');hidden.forEach(o=>{o.visible=false;});
    const target=new WebGLCubeRenderTarget(128,{type:HalfFloatType,generateMipmaps:true});const camera=new CubeCamera(.1,100,target);camera.position.copy(at);
    const pmrem=new PMREMGenerator(renderer);
    try{camera.update(renderer,scene);reflection=pmrem.fromCubemap(target.texture);for(const m of materials.waterMaterials){m.envMap=reflection.texture;m.needsUpdate=true;}}
    finally{hidden.forEach(o=>{o.visible=true;});target.dispose();pmrem.dispose();}
   }
  };
 }catch(error){dispose();throw error;}
}
