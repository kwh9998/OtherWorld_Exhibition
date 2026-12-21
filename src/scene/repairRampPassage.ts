import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferAttribute, type Material, type Object3D } from 'three';

/** Remove the support-box intrusion from the existing atrium opening. The
 * surrounding floor provides the cap; original exports remain untouched. */
export function repairRampPassage(root:Object3D,concrete?:Material):void {
  root.updateWorldMatrix(true,true);
  root.getObjectByName('Box9')?.traverse(o=>{
    if(!(o instanceof Mesh))return;
    const source=o.geometry,attributes=Object.entries(source.attributes) as [string,BufferAttribute][],stride=attributes.reduce((s,[,a])=>s+a.itemSize,0);
    const vertex=(id:number)=>attributes.flatMap(([,a])=>Array.from({length:a.itemSize},(_,j)=>a.getComponent(id,j)));
    const positionOffset=attributes.slice(0,attributes.findIndex(([name])=>name==='position')).reduce((s,[,a])=>s+a.itemSize,0);
    const world=(v:number[])=>new Vector3().fromArray(v,positionOffset).applyMatrix4(o.matrixWorld);
    // The four limits bound the ramp void only, below the intact upper floor.
    const planes=[(p:Vector3)=>p.x+7.7,(p:Vector3)=>3.3-p.x,(p:Vector3)=>p.z+7.1,(p:Vector3)=>1.45-p.z];
    const clip=(polygon:number[][],distance:(p:Vector3)=>number,inside:boolean)=>{
      const out:number[][]=[];
      for(let i=0;i<polygon.length;i++){
        const a=polygon[i],b=polygon[(i+1)%polygon.length],da=distance(world(a)),db=distance(world(b));
        const keepA=inside?da>=0:da<=0,keepB=inside?db>=0:db<=0;
        if(keepA)out.push(a);
        if(keepA!==keepB){const t=da/(da-db);out.push(a.map((v,j)=>v+(b[j]-v)*t));}
      }
      return out;
    };
    const output:number[]=[];let removedArea=0;
    const emit=(polygon:number[][])=>{for(let j=1;j<polygon.length-1;j++)output.push(...polygon[0],...polygon[j],...polygon[j+1]);};
    const index=source.index,count=index?.count??source.attributes.position.count;
    for(let i=0;i<count;i+=3){
      let polygon=[0,1,2].map(j=>vertex(index?index.getX(i+j):i+j));
      for(const plane of planes){if(!polygon.length)break;emit(clip(polygon,plane,false));polygon=clip(polygon,plane,true);}
      if(polygon.length>=3){const a=world(polygon[0]);for(let j=1;j<polygon.length-1;j++)removedArea+=world(polygon[j]).sub(a).cross(world(polygon[j+1]).sub(a)).length()*.5;}
    }
    const geometry=new BufferGeometry();let offset=0;
    for(const [name,a] of attributes){const values:number[]=[];for(let i=0;i<output.length;i+=stride)values.push(...output.slice(i+offset,i+offset+a.itemSize));geometry.setAttribute(name,new Float32BufferAttribute(values,a.itemSize));offset+=a.itemSize;}
    geometry.setIndex(Array.from({length:output.length/stride},(_,i)=>i));geometry.computeBoundingBox();geometry.computeBoundingSphere();
    o.geometry=geometry;o.userData.rampIntrusionRepair={removedArea,sourceTriangles:count/3,triangles:geometry.index!.count/3};
  });
  const ramp=root.getObjectByName('Continuous descending atrium ramp');
  const probeMaterial=new MeshBasicMaterial({side:DoubleSide}),rampFaces:Mesh[]=[];
  ramp?.traverse(o=>{if(o instanceof Mesh){const probe=new Mesh(o.geometry,probeMaterial);probe.matrixWorld.copy(o.matrixWorld);rampFaces.push(probe);}});
  root.getObjectByName('Boolean wall - east return gap infill')?.traverse(o=>{
    if(!(o instanceof Mesh)||!ramp)return;
    const source=o.geometry,attributes=Object.entries(source.attributes) as [string,BufferAttribute][];
    const stride=attributes.reduce((s,[,a])=>s+a.itemSize,0),positionOffset=attributes.slice(0,attributes.findIndex(([name])=>name==='position')).reduce((s,[,a])=>s+a.itemSize,0);
    const vertex=(id:number)=>attributes.flatMap(([,a])=>Array.from({length:a.itemSize},(_,j)=>a.getComponent(id,j)));
    const world=(v:number[])=>new Vector3().fromArray(v,positionOffset).applyMatrix4(o.matrixWorld);
    const inverse=o.matrixWorld.clone().invert(),ray=new Raycaster(),heights=new Map<string,number>(),output:number[]=[];
    let loweredVertices=0;
    const conform=(v:number[])=>{
      const p=world(v),key=p.x.toFixed(5)+','+p.z.toFixed(5);let height=heights.get(key);
      if(height===undefined){ray.set(new Vector3(p.x,2,p.z),new Vector3(0,-1,0));const hits=ray.intersectObjects(rampFaces,false);height=hits.length?Math.min(...hits.map(h=>h.point.y))-.025:Infinity;heights.set(key,height);}
      if(p.y>height){p.y=height;p.applyMatrix4(inverse);v=v.slice();v.splice(positionOffset,3,p.x,p.y,p.z);loweredVertices++;}
      return v;
    };
    const split=(a:number[],b:number[],c:number[],depth=0)=>{
      const points=[world(a),world(b),world(c)],vertices=[a,b,c];
      const lengths=points.map((p,i)=>Math.hypot(p.x-points[(i+1)%3].x,p.z-points[(i+1)%3].z));
      const edge=lengths.indexOf(Math.max(...lengths));
      if(lengths[edge]>.25&&depth<10){const x=vertices[edge],y=vertices[(edge+1)%3],z=vertices[(edge+2)%3],mid=x.map((v,j)=>(v+y[j])*.5);split(x,mid,z,depth+1);split(mid,y,z,depth+1);}
      else output.push(...conform(a),...conform(b),...conform(c));
    };
    const index=source.index,count=index?.count??source.attributes.position.count;
    for(let i=0;i<count;i+=3)split(...[0,1,2].map(j=>vertex(index?index.getX(i+j):i+j)) as [number[],number[],number[]]);
    const geometry=new BufferGeometry();let offset=0;
    for(const [name,a] of attributes){const values:number[]=[];for(let i=0;i<output.length;i+=stride)values.push(...output.slice(i+offset,i+offset+a.itemSize));geometry.setAttribute(name,new Float32BufferAttribute(values,a.itemSize));offset+=a.itemSize;}
    geometry.setIndex(Array.from({length:output.length/stride},(_,i)=>i));geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
    o.geometry=geometry;o.userData.rampInfillRepair={loweredVertices,undersideClearanceMetres:.025,triangles:geometry.index!.count/3};
  });
  probeMaterial.dispose();
  root.getObjectByName('Descending inner parapet')?.traverse(o=>{
    if(!(o instanceof Mesh))return;
    // Split face corners before mapping so caps and sides have independent UVs.
    const geometry=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone(),p=geometry.attributes.position,originalUV=geometry.attributes.uv,uv:number[]=[];
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),normal=new Vector3();
    let repairedTriangles=0;
    geometry.clearGroups();
    for(let i=0;i<p.count;i+=3){
      a.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);b.fromBufferAttribute(p,i+1).applyMatrix4(o.matrixWorld);c.fromBufferAttribute(p,i+2).applyMatrix4(o.matrixWorld);
      const centre=a.clone().add(b).add(c).multiplyScalar(1/3);
      // The distorted upper return is beside the plant passage. Preserve the
      // original texture and UVs throughout the artwork-facing descending wall.
      const repair=centre.x>.65&&centre.y>-.6&&centre.z> -2.6;
      const materialIndex=repair&&concrete?1:0,last=geometry.groups.at(-1);
      if(last&&last.materialIndex===materialIndex)last.count+=3;
      else geometry.addGroup(i,3,materialIndex);
      if(!repair){for(let j=0;j<3;j++)uv.push(originalUV.getX(i+j),originalUV.getY(i+j));continue;}
      repairedTriangles++;
      normal.subVectors(b,a).cross(new Vector3().subVectors(c,a)).normalize();
      // Two metres per concrete tile on the repaired return only.
      for(const v of [a,b,c]){
        if(Math.abs(normal.y)>.7)uv.push(v.x/2,v.z/2);
        else if(Math.abs(normal.x)>Math.abs(normal.z))uv.push(v.z/2,v.y/2);
        else uv.push(v.x/2,v.y/2);
      }
    }
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));geometry.deleteAttribute('tangent');
    geometry.setIndex(Array.from({length:p.count},(_,i)=>i));o.geometry=geometry;
    if(concrete)o.material=[Array.isArray(o.material)?o.material[0]:o.material,concrete];
    o.userData.parapetUVRepair={tileSizeMetres:2,repairedTriangles,originalTriangles:p.count/3-repairedTriangles,positionsUnchanged:true,scope:'upper plant-passage return only'};
  });
}
