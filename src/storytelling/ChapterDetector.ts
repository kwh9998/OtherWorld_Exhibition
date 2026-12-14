import { Box3, Mesh, Object3D, Vector3 } from 'three';
import { chapters, type Chapter, type ChapterId, type GeometryEdge } from './chapters';

interface FloorTriangle {a:Vector3;b:Vector3;c:Vector3;minX:number;maxX:number;minZ:number;maxZ:number;denominator:number;floor:number}
export interface ChapterZone {
  chapter:Chapter;
  /** Editable only by the development helper. The source footprint stays exact. */
  bounds:Box3;
  sourceBounds:Box3;
  floorNames:string[];
  groundOffset:number;
  tolerance:number;
  triangles:FloorTriangle[];
  priority?:number;
  proximity?:{triangles:FloorTriangle[];reach:number};
}
export interface ChapterMatch {zone:ChapterZone;verticalError:number}
const floorTolerance=.34; // Metres: step/eye-height tolerance, not a room coordinate.

/** Invisible zones follow the world-space walkable faces of the original actors. */
export class ChapterDetector {
  readonly zones:ChapterZone[];
  private readonly feet=new Vector3();
  constructor(architecture:Object3D){
    architecture.updateWorldMatrix(true,true);
    const bounds=(name:string)=>{
      const actor=architecture.getObjectByName(name);
      if(!actor)throw new Error(`Chapter geometry is missing: ${name}`);
      return new Box3().setFromObject(actor);
    };
    const edge=(e:GeometryEdge)=>{const b=bounds(e.actor);return e.edge==='minX'?b.min.x:e.edge==='maxX'?b.max.x:e.edge==='minZ'?b.min.z:b.max.z;};
    this.zones=chapters.map(chapter=>{
      const region=new Box3(),triangles:FloorTriangle[]=[];
      for(const [floor,name] of chapter.zone.floors.entries()){
        const actor=architecture.getObjectByName(name);if(!actor)throw new Error(`Chapter floor is missing: ${name}`);
        actor.traverse(o=>{
          if(!(o instanceof Mesh))return;
          const g=o.geometry,p=g.attributes.position,index=g.index,n=index?.count??p.count;
          for(let i=0;i<n;i+=3){
            const a=new Vector3().fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(o.matrixWorld);
            const b=new Vector3().fromBufferAttribute(p,index?index.getX(i+1):i+1).applyMatrix4(o.matrixWorld);
            const c=new Vector3().fromBufferAttribute(p,index?index.getX(i+2):i+2).applyMatrix4(o.matrixWorld);
            const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
            // Some original slabs have inward winding. Read both horizontal
            // faces and resolve the upper envelope per floor below; do not
            // alter source geometry, normals, materials or collision.
            if(Math.abs(normal.y)<.8)continue;
            const denominator=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(denominator)<1e-9)continue;
            triangles.push({a,b,c,minX:Math.min(a.x,b.x,c.x),maxX:Math.max(a.x,b.x,c.x),minZ:Math.min(a.z,b.z,c.z),maxZ:Math.max(a.z,b.z,c.z),denominator,floor});
            region.expandByPoint(a);region.expandByPoint(b);region.expandByPoint(c);
          }
        });
      }
      if(!triangles.length)throw new Error(`No walkable chapter surface for ${chapter.id}`);
      if(chapter.zone.envelope){const envelope=bounds(chapter.zone.envelope);region.min.x=Math.max(region.min.x,envelope.min.x);region.max.x=Math.min(region.max.x,envelope.max.x);region.min.z=Math.max(region.min.z,envelope.min.z);region.max.z=Math.min(region.max.z,envelope.max.z);}
      if(chapter.zone.minX)region.min.x=Math.max(region.min.x,edge(chapter.zone.minX));
      if(chapter.zone.minZ)region.min.z=Math.max(region.min.z,edge(chapter.zone.minZ));
      if(chapter.zone.maxZ)region.max.z=Math.min(region.max.z,edge(chapter.zone.maxZ));
      return{chapter,bounds:region,sourceBounds:region.clone(),floorNames:chapter.zone.floors,groundOffset:0,tolerance:floorTolerance,triangles};
    });
    // Include a gallery's upper ramp approach, rather than waiting until the
    // visitor has passed the ramp's furthest X extent. Clip the real triangles
    // by elevation so the room below cannot inherit this chapter.
    for(const chapter of chapters){
      const approach=chapter.zone.approach;if(!approach)continue;
      const source=this.zones.find(z=>z.floorNames.includes(approach.floor));
      if(!source)throw new Error(`Chapter approach is missing: ${approach.floor}`);
      const floor=source.floorNames.indexOf(approach.floor),level=bounds(approach.level).max.y-approach.depth;
      const triangles=source.triangles.filter(t=>t.floor===floor).flatMap(t=>clipAbove(t,level));
      const region=new Box3();for(const t of triangles)for(const p of [t.a,t.b,t.c])region.expandByPoint(p);
      if(region.isEmpty())throw new Error(`No upper approach surface for ${chapter.id}`);
      const main=this.zones.find(z=>z.chapter.id===chapter.id)!;
      main.bounds.min.x=Math.min(main.bounds.min.x,region.min.x);main.sourceBounds.copy(main.bounds);
      this.zones.push({chapter,bounds:region,sourceBounds:region.clone(),floorNames:[approach.floor],groundOffset:0,tolerance:floorTolerance,triangles,priority:1});
    }
    // The arrival apron belongs to the raised gallery before the first step.
    // Measure against the curved step footprint, preserving the floor below.
    for(const chapter of chapters){
      const forecourt=chapter.zone.forecourt;if(!forecourt)continue;
      const source=this.zones.find(z=>z.floorNames.includes(forecourt.floor));
      const gallery=this.zones.find(z=>z.chapter.id===chapter.id)!;
      if(!source)throw new Error(`Chapter forecourt floor is missing: ${forecourt.floor}`);
      const floor=source.floorNames.indexOf(forecourt.floor),edgeFloor=gallery.floorNames.indexOf(forecourt.edgeSurface);
      const edgeTriangles=gallery.triangles.filter(t=>t.floor===edgeFloor);
      if(!edgeTriangles.length)throw new Error(`Chapter forecourt edge is missing: ${forecourt.edgeSurface}`);
      const triangles=source.triangles.filter(t=>t.floor===floor).map(t=>({...t,floor:0}));
      const edgeBounds=bounds(forecourt.edgeSurface),region=bounds(forecourt.floor);
      region.min.x=Math.max(region.min.x,edgeBounds.min.x-forecourt.reach);region.max.x=Math.min(region.max.x,edgeBounds.max.x+forecourt.reach);
      region.min.z=Math.max(region.min.z,edgeBounds.min.z-forecourt.reach);region.max.z=Math.min(region.max.z,edgeBounds.max.z+forecourt.reach);
      this.zones.push({chapter,bounds:region,sourceBounds:region.clone(),floorNames:[forecourt.floor],groundOffset:0,tolerance:floorTolerance,triangles,priority:1,proximity:{triangles:edgeTriangles,reach:forecourt.reach}});
    }
  }
  match(position:Vector3,eyeHeight:number,current?:ChapterId):ChapterMatch|undefined{
    this.feet.copy(position);this.feet.y-=eyeHeight;
    const matches=this.zones.map(zone=>this.surface(zone,this.feet,zone.chapter.id===current? .2:0)).filter((m):m is ChapterMatch=>!!m);
    matches.sort((a,b)=>(b.zone.priority??0)-(a.zone.priority??0)||a.verticalError-b.verticalError);
    const active=matches.find(m=>m.zone.chapter.id===current),best=matches[0];
    // Retain the current chapter in a narrow shared edge band, but never retain
    // a different floor over a substantially closer walkable surface.
    return active&&best&&(active.zone.priority??0)>=(best.zone.priority??0)&&active.verticalError<=best.verticalError+.1?active:best;
  }
  private surface(zone:ChapterZone,p:Vector3,margin:number):ChapterMatch|undefined{
    const box=zone.bounds;
    if(p.x<box.min.x-margin||p.x>box.max.x+margin||p.z<box.min.z-margin||p.z>box.max.z+margin||p.y<box.min.y+zone.groundOffset-zone.tolerance-margin||p.y>box.max.y+zone.groundOffset+zone.tolerance+margin)return;
    if(zone.proximity&&!zone.proximity.triangles.some(t=>triangleDistanceSquared(p,t)<=(zone.proximity!.reach+margin)**2))return;
    const heights=new Array<number>(zone.floorNames.length).fill(-Infinity);
    for(const t of zone.triangles){
      if(p.x<t.minX-margin||p.x>t.maxX+margin||p.z<t.minZ-margin||p.z>t.maxZ+margin)continue;
      const u=((t.b.z-t.c.z)*(p.x-t.c.x)+(t.c.x-t.b.x)*(p.z-t.c.z))/t.denominator;
      const v=((t.c.z-t.a.z)*(p.x-t.c.x)+(t.a.x-t.c.x)*(p.z-t.c.z))/t.denominator,w=1-u-v;
      if(u<0||v<0||w<0){
        if(!margin)continue;
        const distance=Math.min(segmentDistanceSquared(p,t.a,t.b),segmentDistanceSquared(p,t.b,t.c),segmentDistanceSquared(p,t.c,t.a));
        if(distance>margin*margin)continue;
      }
      const y=u*t.a.y+v*t.b.y+w*t.c.y+zone.groundOffset;
      heights[t.floor]=Math.max(heights[t.floor],y);
    }
    const error=Math.min(...heights.map(y=>Math.abs(p.y-y)));
    return error<=zone.tolerance+(margin? .1:0)?{zone,verticalError:error}:undefined;
  }
}
function triangleDistanceSquared(p:Vector3,t:FloorTriangle){
  const u=((t.b.z-t.c.z)*(p.x-t.c.x)+(t.c.x-t.b.x)*(p.z-t.c.z))/t.denominator;
  const v=((t.c.z-t.a.z)*(p.x-t.c.x)+(t.a.x-t.c.x)*(p.z-t.c.z))/t.denominator;
  if(u>=0&&v>=0&&u+v<=1)return 0;
  return Math.min(segmentDistanceSquared(p,t.a,t.b),segmentDistanceSquared(p,t.b,t.c),segmentDistanceSquared(p,t.c,t.a));
}
/** Clip a walkable triangle at the gallery approach height, preserving its slope. */
function clipAbove(t:FloorTriangle,height:number):FloorTriangle[]{
  const polygon:Vector3[]=[],points=[t.a,t.b,t.c];
  for(let i=0;i<3;i++){
    const a=points[i],b=points[(i+1)%3],inside=a.y>=height,next=b.y>=height;
    if(inside)polygon.push(a);
    if(inside!==next)polygon.push(a.clone().lerp(b,(height-a.y)/(b.y-a.y)));
  }
  const result:FloorTriangle[]=[];
  for(let i=1;i<polygon.length-1;i++){
    const [a,b,c]=[polygon[0],polygon[i],polygon[i+1]],denominator=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
    if(Math.abs(denominator)<1e-9)continue;
    result.push({a,b,c,denominator,floor:0,minX:Math.min(a.x,b.x,c.x),maxX:Math.max(a.x,b.x,c.x),minZ:Math.min(a.z,b.z,c.z),maxZ:Math.max(a.z,b.z,c.z)});
  }
  return result;
}
function segmentDistanceSquared(p:Vector3,a:Vector3,b:Vector3){
  const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return(p.x-a.x-t*dx)**2+(p.z-a.z-t*dz)**2;
}
