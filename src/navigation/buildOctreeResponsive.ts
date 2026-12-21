import { Box3, Vector3 } from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import { yieldToBrowser } from '../graphics/prepareGraphics';

/** Same partitioning, triangle order and bounds as Three's Octree.build(). */
export async function buildOctreeResponsive(tree:Octree):Promise<void>{
  tree.calcBox();let deadline=performance.now()+8,processed=0;
  const split=async(node:Octree,level:number):Promise<void>=>{
    if(!node.box)return;
    const half=new Vector3().subVectors(node.box.max,node.box.min).multiplyScalar(.5),children:Octree[]=[];
    for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++){
      const box=new Box3();box.min.copy(node.box.min).add(new Vector3(x,y,z).multiply(half));box.max.copy(box.min).add(half);
      const child=new Octree(box);child.maxLevel=node.maxLevel;child.trianglesPerLeaf=node.trianglesPerLeaf;children.push(child);
    }
    let triangle;
    while((triangle=node.triangles.pop())){
      for(const child of children)if(child.box!.intersectsTriangle(triangle))child.triangles.push(triangle);
      if(++processed%128===0&&performance.now()>deadline){await yieldToBrowser();deadline=performance.now()+8;}
    }
    for(const child of children){
      const count=child.triangles.length;
      if(count>node.trianglesPerLeaf&&level<node.maxLevel)await split(child,level+1);
      if(count)node.subTrees.push(child);
    }
  };
  await split(tree,0);
}
