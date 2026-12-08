import { readFile, writeFile } from 'node:fs/promises';
import validator from 'gltf-validator';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Box3, Group, Vector3, Mesh } from 'three';

const root=new URL('../',import.meta.url);
const plan=JSON.parse(await readFile(new URL('artifacts/complete_architecture_plan.json',root),'utf8'));
const batch=process.argv[2];
const assets=(batch?plan.batches.find(b=>b.id===batch).assets:plan.assets).filter(a=>!process.argv[3]||a.key===process.argv[3]);
const results=[];
for(const asset of assets){
  const file=new URL('public'+asset.url,root);
  const bytes=await readFile(file);
  if(bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw Error('Invalid GLB '+asset.url);
  const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  if(doc.cameras||doc.images||doc.animations||doc.extensions?.KHR_lights_punctual)throw Error('Excluded content '+asset.url);
  const validation=await validator.validateBytes(new Uint8Array(bytes),{uri:asset.url,maxIssues:0});
  if(validation.issues.numErrors)throw Error('GLB validation failed '+JSON.stringify(validation.issues));
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  let triangles=0,meshes=0,uvSets=0;
  gltf.scene.traverse(n=>{if(n instanceof Mesh){meshes++;triangles+=(n.geometry.index?.count??n.geometry.attributes.position.count)/3;uvSets=Math.max(uvSets,Object.keys(n.geometry.attributes).filter(k=>/^uv\d*$/.test(k)).length);}});
  const placements=[];
  for(const object of plan.objects.filter(o=>o.source_mesh===asset.source_mesh)){
    const t=object.world_transform_unreal,q=t.rotation_xyzw;
    const instance=new Group();instance.add(gltf.scene);
    instance.position.set(t.translation_cm[0]*.01,t.translation_cm[2]*.01,t.translation_cm[1]*.01);
    instance.quaternion.set(-q[0],-q[2],-q[1],q[3]);instance.scale.set(t.scale[0],t.scale[2],t.scale[1]);
    const bounds=new Box3().setFromObject(instance),c=bounds.getCenter(new Vector3()).toArray(),e=bounds.getSize(new Vector3()).multiplyScalar(.5).toArray();
    const ue=object.expected_actor_bounds_unreal,ec=[ue.origin_cm[0],ue.origin_cm[2],ue.origin_cm[1]].map(x=>x*.01),ee=[ue.extent_cm[0],ue.extent_cm[2],ue.extent_cm[1]].map(x=>x*.01);
    const boundsError=Math.max(...c.map((x,i)=>Math.abs(x-ec[i])),...e.map((x,i)=>Math.abs(x-ee[i])));
    placements.push({id:object.id,name:object.name,boundsErrorMetres:boundsError,centre:c,extent:e});
    if(boundsError>.005)throw Error(`Placement differs >5 mm: ${object.name} ${boundsError}m`);
  }
  if(asset.uv_channels_lod0 && uvSets<asset.uv_channels_lod0)throw Error('Missing UV channels '+asset.source_mesh);
  results.push({asset:asset.source_mesh,url:asset.url,bytes:bytes.length,triangles,meshes,uvSets,slots:asset.slots,materials:doc.materials?.length??0,issues:validation.issues,placements});
}
const summary={batch:batch??'all',assets:results.length,bytes:results.reduce((s,r)=>s+r.bytes,0),uniqueTriangles:results.reduce((s,r)=>s+r.triangles,0),instanceTriangles:results.reduce((s,r)=>s+r.triangles*r.placements.length,0),
  errors:results.reduce((s,r)=>s+r.issues.numErrors,0),warnings:results.reduce((s,r)=>s+r.issues.numWarnings,0),maxBoundsErrorMetres:Math.max(...results.flatMap(r=>r.placements.map(p=>p.boundsErrorMetres))),results};
await writeFile(new URL(`artifacts/${batch??'complete_architecture'}${process.argv[3]?'_'+process.argv[3]:''}_validation.json`,root),JSON.stringify(summary,null,2));
console.log(JSON.stringify({...summary,results:undefined}));
