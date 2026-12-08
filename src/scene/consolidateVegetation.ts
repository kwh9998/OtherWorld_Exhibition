import { Box3, InstancedMesh, Matrix4, Object3D, Vector3 } from 'three';

/** Coalesce compatible PCG instance groups only within the same spatial region. */
export function consolidateVegetation(root:Object3D):{sources:number;batches:number;savedDraws:number} {
  root.updateWorldMatrix(true,true);const groups=new Map<string,InstancedMesh[]>(),center=new Vector3();
  root.traverse(o=>{
    if(!(o instanceof InstancedMesh)||Array.isArray(o.material)||o.material.transparent)return;
    new Box3().setFromObject(o).getCenter(center);
    const key=`${o.geometry.uuid}:${o.material.uuid}:${Math.floor(center.x/10)}:${Math.floor(center.y/3)}:${Math.floor(center.z/10)}`;
    const list=groups.get(key)??[];list.push(o);groups.set(key,list);
  });
  const inverse=new Matrix4().copy(root.matrixWorld).invert(),matrix=new Matrix4(),world=new Matrix4();let sources=0,batches=0;
  for(const list of groups.values()){
    if(list.length<2)continue;const merged=new InstancedMesh(list[0].geometry,list[0].material,list.reduce((n,o)=>n+o.count,0));
    merged.name=`Vegetation render instances ${++batches}`;merged.castShadow=list[0].castShadow;merged.receiveShadow=list[0].receiveShadow;
    merged.userData={renderBatch:true,category:'vegetation',sourceObjects:list.map(o=>o.uuid)};let index=0;
    for(const mesh of list){world.multiplyMatrices(inverse,mesh.matrixWorld);for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);merged.setMatrixAt(index++,matrix.premultiply(world));}mesh.visible=false;mesh.userData.renderBatch=merged.name;sources++;}
    merged.instanceMatrix.needsUpdate=true;merged.computeBoundingBox();merged.computeBoundingSphere();root.add(merged);
  }
  return{sources,batches,savedDraws:sources-batches};
}
