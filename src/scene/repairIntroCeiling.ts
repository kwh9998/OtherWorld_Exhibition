import { Box3, BufferGeometry, Float32BufferAttribute, Mesh, ShapeUtils, Vector2, Vector3, type BufferAttribute, type Object3D } from 'three';

/** Close the small wedge where the Intro's angled walls meet the curved slab.
 * The existing floor actor owns the infill, so its surface treatments also apply. */
export function repairIntroCeiling(root:Object3D):void {
  const floor=root.getObjectByName('Upper gallery floor');
  let source:Mesh|undefined;
  floor?.traverse(o=>{if(o instanceof Mesh&&!source)source=o;});
  if(!source||floor?.getObjectByName('Intro ceiling - sealed west corner'))return;
  root.updateWorldMatrix(true,true);
  const position=source.geometry.attributes.position,normal=source.geometry.attributes.normal;
  const boundary=new Map<string,Vector3>();
  for(let i=0;i<position.count;i++){
    const p=new Vector3().fromBufferAttribute(position,i).applyMatrix4(source.matrixWorld);
    if(p.x> -15&&p.x< -3&&p.z>3&&p.z<13&&Math.abs(p.y+.2)<.001&&normal.getY(i)<-.9)
      boundary.set(`${p.x.toFixed(4)},${p.z.toFixed(4)}`,p);
  }
  const arc=[...boundary.values()].sort((a,b)=>a.z-b.z);
  if(arc.length!==5)return;
  let polygon=arc.map(p=>new Vector2(p.x,p.z));
  polygon.push(new Vector2(-15,arc.at(-1)!.z),new Vector2(-15,arc[0].z));
  // Clip the extension to the room side of each wall, overlapping into the wall
  // by 5 cm to avoid hairline openings without covering adjacent rooms.
  const inside=new Vector2(-2,8);
  for(const name of ['Box8','Box10']){
    const wall=root.getObjectByName(name);if(!wall)return;
    let mesh:Mesh|undefined;wall.traverse(o=>{if(o instanceof Mesh&&!mesh)mesh=o;});if(!mesh)return;
    const box=new Box3().setFromBufferAttribute(mesh.geometry.attributes.position as BufferAttribute);
    const corners=[[box.min.x,box.min.z],[box.max.x,box.min.z],[box.max.x,box.max.z],[box.min.x,box.max.z]].map(([x,z])=>{
      const p=new Vector3(x,box.max.y,z).applyMatrix4(mesh!.matrixWorld);return new Vector2(p.x,p.z);
    });
    const edges=corners.map((a,i)=>{const b=corners[(i+1)%4],n=new Vector2(a.y-b.y,b.x-a.x).normalize();if(n.dot(inside.clone().sub(a))<0)n.negate();return{a,b,n,length:a.distanceToSquared(b),distance:n.dot(inside.clone().sub(a))};});
    const longest=Math.max(...edges.map(e=>e.length));
    const edge=edges.filter(e=>e.length>longest*.99).sort((a,b)=>a.distance-b.distance)[0];
    const distance=(p:Vector2)=>edge.n.dot(p.clone().sub(edge.a))+.05,out:Vector2[]=[];
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length],da=distance(a),db=distance(b);
      if(da>=0)out.push(a);
      if((da>=0)!==(db>=0))out.push(a.clone().lerp(b,da/(da-db)));
    }
    polygon=out;
  }
  if(polygon.length<3)return;
  const inverse=source.matrixWorld.clone().invert(),vertices:number[]=[],uv:number[]=[];
  for(const p of polygon){
    vertices.push(...new Vector3(p.x,arc[0].y,p.y).applyMatrix4(inverse).toArray());
    // The exported slab uses a two-metre tile with a one-tile V offset.
    uv.push(p.x*.5,p.y*.5+1);
  }
  const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  const indices=ShapeUtils.triangulateShape(polygon,[]).flat();
  // In the XZ plane positive 2D winding faces down into the Intro room.
  for(let i=0;i<indices.length;i+=3){const a=polygon[indices[i]],b=polygon[indices[i+1]],c=polygon[indices[i+2]];if((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)<0)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];}
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const patch=new Mesh(geometry,source.material);patch.name='Intro ceiling - sealed west corner';patch.applyMatrix4(source.matrix);
  patch.castShadow=patch.receiveShadow=true;patch.userData.introCeilingInfill=true;source.parent!.add(patch);
}
