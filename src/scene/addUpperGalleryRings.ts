import { Box3, Group, Mesh, Object3D, Quaternion, Raycaster, Vector3 } from 'three';
import type { TreeRecord } from '../interactions/TreeRecord';

const UP=new Vector3(0,1,0);

function vertices(object:Object3D):Vector3[]{
  object.updateMatrixWorld(true);const points:Vector3[]=[];
  object.traverse(node=>{if(node instanceof Mesh){const positions=node.geometry.attributes.position;for(let i=0;i<positions.count;i++)points.push(new Vector3().fromBufferAttribute(positions,i).applyMatrix4(node.matrixWorld));}});
  return points;
}

/** The scans have baked tilts: their smallest covariance axis is the slice normal. */
function sliceNormal(points:Vector3[],toward:Vector3):Vector3{
  const mean=points.reduce((sum,p)=>sum.add(p),new Vector3()).divideScalar(points.length);
  const a=[[0,0,0],[0,0,0],[0,0,0]],basis=[[1,0,0],[0,1,0],[0,0,1]];
  for(const p of points){const v=p.clone().sub(mean).toArray();for(let i=0;i<3;i++)for(let j=0;j<3;j++)a[i][j]+=v[i]*v[j];}
  for(let iteration=0;iteration<24;iteration++){
    let p=0,q=1;for(const [i,j] of [[0,2],[1,2]])if(Math.abs(a[i][j])>Math.abs(a[p][q])){p=i;q=j;}
    if(Math.abs(a[p][q])<1e-10)break;
    const angle=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(angle),s=Math.sin(angle);
    const app=a[p][p],aqq=a[q][q],apq=a[p][q];a[p][p]=c*c*app-2*s*c*apq+s*s*aqq;a[q][q]=s*s*app+2*s*c*apq+c*c*aqq;a[p][q]=a[q][p]=0;
    for(let k=0;k<3;k++){
      if(k!==p&&k!==q){const x=a[k][p],y=a[k][q];a[k][p]=a[p][k]=c*x-s*y;a[k][q]=a[q][k]=s*x+c*y;}
      const x=basis[k][p],y=basis[k][q];basis[k][p]=c*x-s*y;basis[k][q]=s*x+c*y;
    }
  }
  const axis=[0,1,2].sort((i,j)=>a[i][i]-a[j][j])[0];
  const normal=new Vector3(basis[0][axis],basis[1][axis],basis[2][axis]).normalize();
  return normal.dot(toward)<0?normal.negate():normal;
}

/** Reuse the existing scans and materials, with independent placement and interaction IDs. */
export function addUpperGalleryRings(artworks:Group,architecture:Object3D){
  architecture.updateMatrixWorld(true);artworks.updateMatrixWorld(true);
  const wall=architecture.getObjectByName('Descending inner parapet');
  if(!wall)throw new Error('The upper tree-ring display wall is missing.');
  const wallMeshes:Mesh[]=[];wall.traverse(o=>{if(o instanceof Mesh)wallMeshes.push(o);});
  const profiles=['Maple','Alder','Walnut','Oak'];
  const xs=[1.65,-.55,-2.75,-4.95],diameters=[.50,.47,.52,.50];
  const originals=[...artworks.children];let meshes=0,triangles=0;
  for(let i=0;i<profiles.length;i++){
    const template=originals.find(o=>(o.userData.treeRecord as TreeRecord|undefined)?.species?.startsWith(profiles[i])&&!o.userData.sourceComponent?.endsWith('StaticMeshActor_128.StaticMeshComponent0'));
    if(!template)throw new Error(`Missing reusable ${profiles[i]} tree ring.`);
    const ray=new Raycaster(new Vector3(xs[i],.205+.184*xs[i],-2),new Vector3(0,0,1));
    const hit=ray.intersectObjects(wallMeshes,false)[0];
    if(!hit?.face)throw new Error(`Upper ring ${i+1} could not be mounted on the wall.`);
    const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);if(normal.z>0)normal.negate();
    const probe=hit.point.clone().addScaledVector(normal,-.025);probe.y=3;
    const top=new Raycaster(probe,new Vector3(0,-1,0)).intersectObjects(wallMeshes,false)[0];
    if(!top)throw new Error(`Upper ring ${i+1} wall height is unavailable.`);
    const mount=hit.point.clone();mount.y=top.point.y-.56;

    const copy=template.clone(true);copy.name=`Reused ${profiles[i]} scan`;copy.userData={};
    const points=vertices(copy),bounds=new Box3().setFromPoints(points),centre=bounds.getCenter(new Vector3());
    const sourceNormal=sliceNormal(points,new Vector3(-3,-2.4,-2.5).sub(centre));
    const centered=new Group();centered.position.copy(centre).negate();centered.add(copy);
    const ring=new Group();ring.name=`Upper gallery tree ring ${String(i+1).padStart(2,'0')} - ${profiles[i]}`;ring.add(centered);
    ring.quaternion.copy(new Quaternion().setFromUnitVectors(sourceNormal,normal));
    const right=UP.clone().cross(normal).normalize(),aligned=vertices(ring);
    const width=aligned.map(p=>p.dot(right)),height=aligned.map(p=>p.y);
    ring.scale.setScalar(diameters[i]/Math.max(Math.max(...width)-Math.min(...width),Math.max(...height)-Math.min(...height)));
    const back=Math.min(...vertices(ring).map(p=>p.dot(normal)));
    ring.position.copy(mount).addScaledVector(normal,.012-back);
    const id=`web:years-upper-ring-${String(i+1).padStart(2,'0')}`;
    const record:TreeRecord={...template.userData.treeRecord,title:ring.name,sourceActorName:ring.name};
    ring.userData={...template.userData,sourceActor:id,sourceComponent:id,interactionId:id,interactionEnabled:false,treeRecord:record,webAdded:true,
      folder:'Artwork/Years/Upper wall',mountPoint:mount.toArray(),mountNormal:normal.toArray()};
    ring.traverse(o=>{if(o instanceof Mesh){o.castShadow=true;o.receiveShadow=true;meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
    artworks.add(ring);
  }
  artworks.updateMatrixWorld(true);
  return {objects:profiles.length,meshes,triangles};
}
