import { Mesh, MeshPhysicalMaterial, Object3D } from 'three';

/** A reversible, map-shaped inspection glow; never moves a mounted artwork. */
export class RingInspection {
  private readonly originals = new Map<Mesh,MeshPhysicalMaterial|MeshPhysicalMaterial[]>();
  private readonly highlights:MeshPhysicalMaterial[]=[];
  private remaining=0;
  start(object:Object3D):void {
    this.reset();this.remaining=6;
    object.traverse(node=>{
      if(!(node instanceof Mesh))return;
      const source=node.material as MeshPhysicalMaterial|MeshPhysicalMaterial[];
      this.originals.set(node,source);
      const clone=(material:MeshPhysicalMaterial)=>{
        const copy=material.clone();copy.onBeforeCompile=material.onBeforeCompile;copy.customProgramCacheKey=material.customProgramCacheKey.bind(material);
        copy.emissive.setRGB(.7,.32,.07);copy.emissiveMap=material.map;copy.emissiveIntensity=0;
        this.highlights.push(copy);return copy;
      };
      node.material=Array.isArray(source)?source.map(clone):clone(source);
    });
  }
  update(dt:number):boolean {
    if(this.remaining<=0)return false;
    this.remaining=Math.max(0,this.remaining-dt);
    const elapsed=6-this.remaining;
    const envelope=Math.min(1,elapsed/.6,this.remaining/.8);
    this.highlights.forEach(m=>{m.emissiveIntensity=envelope*(.16+.1*Math.sin(elapsed*Math.PI));});
    if(!this.remaining)this.reset();return this.remaining>0;
  }
  reset():void {this.originals.forEach((material,node)=>{node.material=material;});this.originals.clear();this.highlights.forEach(m=>m.dispose());this.highlights.length=0;this.remaining=0;}
}
