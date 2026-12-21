import { Box3, Vector3, ClampToEdgeWrapping, Group, InstancedMesh, Mesh, type Material, type MeshPhysicalMaterial, type Object3D } from 'three';
import { consolidateVegetation } from './consolidateVegetation';
import { createAssetGLTFLoader, preloadGLTFs } from '../assets/loaders';
import { fetchAsset } from '../assets/urls';
import { ContentMaterials, type ContentMaterialDefinition } from '../materials/ContentMaterials';
import { sourceMatrix, type SourceTransform } from './loadExhibitionContent';

interface LocalMaterial extends ContentMaterialDefinition {clamp?:boolean;alphaTest?:number}
interface RevisionObject {
  id:string;actor_id:string;name:string;source_mesh:string;url:string;world_transform:SourceTransform;
  materials:(string|null)[];slots:string[];instances?:SourceTransform[];collision:boolean;castShadow?:boolean;scope?:string;
}
interface RevisionManifest {
  version:number;objects:RevisionObject[];removed:{name:string;actor_id:string}[];materials:Record<string,LocalMaterial>;
  lights:{name:string;transform:SourceTransform;direction:number[];color:[number,number,number];intensity:number;radius:number;outer:number;inner:number}[];
  statistics:Record<string,number>;
}

/** Shared overlay of the saved Unreal revisions. Source actor IDs survive. */
export class LocalUnrealUpdates {
  private readonly customized=new Set<Material>();
  private readonly textureCopies:NonNullable<MeshPhysicalMaterial['map']>[]=[];
  private readonly deferred:{bounds:Box3;load?:()=>Promise<Object3D[]>}[]=[];
  private disposed=false;
  private constructor(private readonly materials:ContentMaterials){}
  static async create(content:Object3D,solids:Group,originalMaterials:ContentMaterials,anisotropy:number){
    const response=await fetchAsset('/models/local-updates/manifest.json');if(!response.ok)throw Error('Local Unreal revisions are unavailable.');
    const manifest=await response.json() as RevisionManifest;if(manifest.version!==1)throw Error('Unknown local Unreal revision format.');
    const layer=new LocalUnrealUpdates(await ContentMaterials.create(manifest.materials,anisotropy));
    const loader=createAssetGLTFLoader();
    const getMaterial=async(path:string|null)=>{
      const definition=path?manifest.materials[path]:undefined;
      const material=await (definition?layer.materials:originalMaterials).get(path);
      if(definition&&!layer.customized.has(material)){
        if(definition.clamp&&material.map){material.map=material.map.clone();material.map.wrapS=material.map.wrapT=ClampToEdgeWrapping;layer.textureCopies.push(material.map);if(material.emissiveMap)material.emissiveMap=material.map;}
        if(definition.alphaTest!==undefined)material.alphaTest=definition.alphaTest;
        if(path?.includes('Natural_Moss'))material.sheen=0;
        material.needsUpdate=true;layer.customized.add(material);
      }
      return material;
    };
    for(const removed of manifest.removed){content.getObjectByName(removed.name)?.removeFromParent();solids.getObjectByName(removed.name)?.removeFromParent();}
    const loadRows=async(rows:RevisionObject[])=>{
    const assets=await preloadGLTFs(loader,rows.map(o=>o.url));
    const initializedActors=new Set<string>();
    const added:Object3D[]=[];
    for(const row of rows){
      if(layer.disposed)return [];
      const asset=assets.get(row.url)!;asset.scene.updateWorldMatrix(true,true);
      // A retained group preserves interactive artwork links and stable actor identities.
      let actor=content.getObjectByName(row.name) as Group|undefined;
      if(actor&&actor.userData.sourceActor!==row.actor_id)throw Error(`Ambiguous local actor ${row.name}`);
      if(!actor){actor=new Group();actor.name=row.name;content.add(actor);}
      if(!initializedActors.has(row.actor_id)){actor.clear();initializedActors.add(row.actor_id);actor.userData.sourceComponents=[];}
      actor.userData.sourceComponents.push(row.id);
      actor.userData={...actor.userData,sourceActor:row.actor_id,sourceComponent:row.id,sourceMesh:row.source_mesh,localUnrealRevision:true,artworkLink:/^Rectangle[2-5]$/.test(row.name),category:actor.userData.category??'local-decoration'};
      if(row.instances){actor.position.set(0,0,0);actor.quaternion.identity();actor.scale.set(1,1,1);}else{
        actor.position.fromArray(row.world_transform.translation);actor.quaternion.fromArray(row.world_transform.rotation);actor.scale.fromArray(row.world_transform.scale);
      }
      const nodes:Mesh[]=[];asset.scene.traverse(n=>{if(n instanceof Mesh)nodes.push(n);});
      for(const node of nodes){
        const source=Array.isArray(node.material)?node.material[0]:node.material;
        const association=asset.parser.associations.get(node);
        const primitive=association?.meshes!==undefined&&association.primitives!==undefined?asset.parser.json.meshes[association.meshes].primitives[association.primitives]:undefined;
        const slot=Number(source.name.match(/Slot_(\d+)$/)?.[1]??primitive?.material??0);
        const path=row.materials[slot]??null;const material=await getMaterial(path);
        const mesh=row.instances?new InstancedMesh(node.geometry,material,row.instances.length):new Mesh(node.geometry,material);
        mesh.name=row.name+' - '+slot;mesh.userData={sourceMaterial:path,sourceMaterialSlot:slot,localUnrealRevision:true};mesh.castShadow=row.castShadow??!path?.includes('Natural_Moss');mesh.receiveShadow=true;
        if(mesh instanceof InstancedMesh){
          row.instances!.forEach((t,i)=>mesh.setMatrixAt(i,sourceMatrix(t).multiply(node.matrixWorld)));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();
        }else{mesh.matrix.copy(node.matrixWorld);mesh.matrixAutoUpdate=false;}
        actor.add(mesh);
      }
      solids.getObjectByName(row.name)?.removeFromParent();
      if(row.collision)solids.add(actor.clone(true));
      added.push(actor);
    }
    return added;
    };
    const streamed=manifest.objects.filter(o=>!o.collision&&!/^Rectangle/.test(o.name));
    await loadRows(manifest.objects.filter(o=>!streamed.includes(o)));
    for(const scope of ['individuality','relationship']){
    const rows=streamed.filter(o=>(o.scope??'individuality')===scope);
    const bounds=new Box3();
    for(const row of rows)bounds.expandByPoint(new Vector3().fromArray(row.world_transform.translation));
    const details=new Group();details.name=scope+' streamed decorations';content.add(details);
    if(rows.length)layer.deferred.push({bounds,load:async()=>{
      const added=await loadRows(rows);
      if(layer.disposed)return [];
      // Keep late render batches separate from the already batched original scene.
      for(const actor of added)details.attach(actor);
      consolidateVegetation(details);
      content.updateWorldMatrix(true,true);
      content.userData[scope+'Details']='loaded';
      return [details];
    }});
    content.userData[scope+'Details']=rows.length?'deferred':'loaded';
    }
    // Current Unreal lights are loaded by ExhibitionLighting before shadow baking.
    content.updateWorldMatrix(true,true);solids.updateWorldMatrix(true,true);content.userData.localUnrealUpdates=manifest.statistics;
    return layer;
  }
  async update(position:Vector3):Promise<Object3D[]> {
    // Both planted rooms are upstairs. Start approaching loads from the ramp,
    // while leaving the downstairs entrance and welcome screen download-free.
    if(this.disposed||position.y<-.8)return [];
    const added=await Promise.all(this.deferred.map(async job=>{
      if(!job.load||job.bounds.distanceToPoint(position)>12)return [];
      const load=job.load;job.load=undefined;
      try{return await load();}catch(error){if(!this.disposed)job.load=load;throw error;}
    }));
    return added.flat();
  }
  dispose(){this.disposed=true;this.deferred.length=0;this.materials.dispose();this.textureCopies.forEach(t=>t.dispose());}
}
