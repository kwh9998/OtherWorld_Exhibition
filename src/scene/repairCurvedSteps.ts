import { Mesh, Object3D, Vector3 } from 'three';

/** The exported stairs have reversed caps but correctly wound side walls.
 * Correct browser copies only: preserve every vertex, UV, face and side-wall normal.
 */
export function repairCurvedSteps(root:Object3D):void {
  const steps:Mesh[]=[];
  root.traverse(o=>{if(o instanceof Mesh&&/^SM_06[3-7]_Shallow_curved_step_/.test(o.name))steps.push(o);});
  if(!steps.length)return;
  if(steps.length!==5)throw new Error('Curved-step orientation repair requires all five source treads.');
  for(const mesh of steps)repairCaps(mesh,'curvedStepRepair');
}

/** The raised projection platform has the same reversed-cap export defect. */
export function repairRaisedGalleryFloor(root:Object3D):void {
  const floor=root.getObjectByName('SM_059_Right_raised_gallery_floor');
  if(floor instanceof Mesh)repairCaps(floor,'raisedGalleryFloorRepair');
}

function repairCaps(mesh:Mesh,reportKey:string):void {
    const original=mesh.geometry,p=original.attributes.position,index=original.index;
    if(!index)throw new Error(`Expected indexed source stairs: ${mesh.name}`);
    const heights=Array.from({length:p.count},(_,i)=>p.getY(i)),top=Math.max(...heights),bottom=Math.min(...heights);
    const a=new Vector3(),b=new Vector3(),c=new Vector3();
    const caps:number[]=[],capVertices=new Set<number>(),sideVertices=new Set<number>();
    let sourceVolume=0,correctedVolume=0,topUp=0,topDown=0,bottomUp=0,bottomDown=0;
    for(let i=0;i<index.count;i+=3){
      const ids=[0,1,2].map(j=>index.getX(i+j));
      a.fromBufferAttribute(p,ids[0]);b.fromBufferAttribute(p,ids[1]);c.fromBufferAttribute(p,ids[2]);
      const points=[a,b,c],face=b.clone().sub(a).cross(c.clone().sub(a));
      const isTop=points.every(v=>Math.abs(v.y-top)<1e-6),isBottom=points.every(v=>Math.abs(v.y-bottom)<1e-6);
      const volume=a.dot(b.clone().cross(c))/6;sourceVolume+=volume;
      correctedVolume+=volume*(isTop||isBottom?-1:1);
      if(isTop){if(face.y>0)topUp++;else topDown++;}
      if(isBottom){if(face.y>0)bottomUp++;else bottomDown++;}
      if(isTop||isBottom){caps.push(i);ids.forEach(id=>capVertices.add(id));}
      else ids.forEach(id=>sideVertices.add(id));
    }
    if(topUp>0&&bottomDown>0&&topDown===0&&bottomUp===0)return;
    if(topUp||bottomDown||!topDown||!bottomUp||[...capVertices].some(id=>sideVertices.has(id)))throw new Error(`Unexpected stair cap topology: ${mesh.name}`);
    const geometry=original.clone(),indices=geometry.index!,normals=geometry.attributes.normal,tangents=geometry.attributes.tangent;
    for(const i of caps){const b=indices.getX(i+1);indices.setX(i+1,indices.getX(i+2));indices.setX(i+2,b);}
    for(const i of capVertices){
      normals.setXYZ(i,-normals.getX(i),-normals.getY(i),-normals.getZ(i));
      if(tangents)tangents.setW(i,-tangents.getW(i));
    }
    indices.needsUpdate=true;normals.needsUpdate=true;if(tangents)tangents.needsUpdate=true;
    mesh.geometry=geometry;
    mesh.userData[reportKey]={method:'reverse exported top/bottom caps only',triangles:indices.count/3,correctedTopTriangles:topDown,correctedBottomTriangles:bottomUp,sourceSignedVolume:sourceVolume,correctedSignedVolume:correctedVolume,positionsAndUVsUnchanged:true};
}
