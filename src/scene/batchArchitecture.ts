import { BatchedMesh, InstancedMesh, Matrix4, Mesh, Object3D, type Material, type BufferAttribute } from 'three';

/** Render-only batches. Named source actors remain intact for IDs and collision. */
export function batchArchitecture(root:Object3D,projectionReceivers:string[]):{sources:number;batches:number;savedDraws:number} {
  const groups=new Map<string,Mesh[]>();root.updateWorldMatrix(true,true);
  root.traverse(o=>{
    if(!(o instanceof Mesh)||o instanceof InstancedMesh||Array.isArray(o.material)||o.material.transparent||o.geometry.morphAttributes.position||o.matrixWorld.determinant()<=0)return;
    let actor:Object3D|null=o;while(actor&&!actor.userData.sourceActor)actor=actor.parent;
    if(!actor||/ceiling/i.test(actor.name)||projectionReceivers.includes(actor.name)||o.customDepthMaterial||o.onBeforeRender!==Object3D.prototype.onBeforeRender)return;
    const g=o.geometry;if(!g.index||g.groups.length>1)return;
    const layout=Object.entries(g.attributes as Record<string,BufferAttribute>).map(([k,a])=>`${k}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}`).sort().join('|');
    const key=`${o.material.uuid}:${layout}:${o.castShadow}:${o.receiveShadow}`;
    const list=groups.get(key)??[];list.push(o);groups.set(key,list);
  });
  const inverse=new Matrix4().copy(root.matrixWorld).invert();let sources=0,batches=0;
  for(const list of groups.values()){
    if(list.length<2)continue;
    const vertices=list.reduce((s,m)=>s+m.geometry.attributes.position.count,0),indices=list.reduce((s,m)=>s+m.geometry.index!.count,0);
    const batch=new BatchedMesh(list.length,vertices,indices,list[0].material as Material);
    batch.name=`Static architecture render batch ${++batches}`;batch.userData={renderBatch:true,sourceObjects:list.map(m=>m.uuid)};
    batch.castShadow=list[0].castShadow;batch.receiveShadow=list[0].receiveShadow;batch.sortObjects=false;
    const geometryIds=new Map<Mesh['geometry'],number>();
    for(const mesh of list){let geometry=geometryIds.get(mesh.geometry);if(geometry===undefined){geometry=batch.addGeometry(mesh.geometry);geometryIds.set(mesh.geometry,geometry);}
      const instance=batch.addInstance(geometry);batch.setMatrixAt(instance,new Matrix4().multiplyMatrices(inverse,mesh.matrixWorld));
      mesh.userData.renderBatch={batch:batch.name,instance};mesh.visible=false;sources++;
    }
    batch.computeBoundingBox();batch.computeBoundingSphere();root.add(batch);
  }
  return {sources,batches,savedDraws:sources-batches};
}
