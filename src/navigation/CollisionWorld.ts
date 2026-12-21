import { Box3, Mesh, Object3D, Ray, Triangle, Vector3 } from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { buildOctreeResponsive } from './buildOctreeResponsive';

let physicsReady: Promise<void> | undefined;

/** Triangle collision from the export, with a smooth walking proxy for the very narrow north stair treads. */
export class CollisionWorld {
  static async create(root: Object3D): Promise<CollisionWorld> {
    await (physicsReady ??= RAPIER.init());
    const world=new CollisionWorld(root),started=performance.now();
    try{
      await buildOctreeResponsive(world.tree);world.timings.indexMs=performance.now()-started;
      world.physics.step();world.timings.totalMs=world.timings.surfacesMs+world.timings.indexMs;
      return world;
    }catch(error){world.dispose();throw error;}
  }
  readonly physics = new RAPIER.World({ x: 0, y: 0, z: 0 });
  readonly architectureHandles = new Set<number>();
  readonly colliderNames = new Map<number, string>();
  readonly tree = new Octree();
  readonly bounds = new Box3();
  readonly excluded: string[] = [];
  readonly owners = new WeakMap<Triangle, string>();
  readonly proxies: string[] = [];
  triangleCount = 0;
  meshCount = 0;
  readonly timings={surfacesMs:0,indexMs:0,totalMs:0};

  private constructor(root: Object3D) {
    const started=performance.now();
    // Five levels avoid duplicating broad floor triangles across thousands of
    // tiny cells. All source triangles and the Rapier colliders remain intact.
    this.tree.maxLevel = 5;
    this.tree.trianglesPerLeaf = 48;
    root.updateWorldMatrix(true, true);
    const northStairs: Box3[] = [];
    root.traverse(object => {
      if (!(object instanceof Mesh)||object.userData.renderBatch===true) return;
      let actor: Object3D | null = object;
      while (actor && !actor.userData.sourceActor) actor = actor.parent;
      // Fabric remains visible and casts shadows, but visitors can pass through it.
      if (actor && /curtain.*panel/i.test(actor.name)) {
        if (!this.excluded.includes(actor.name)) this.excluded.push(actor.name);
        return;
      }
      if (actor && /^North stair \d+$/.test(actor.name)) {
        northStairs.push(new Box3().setFromObject(object));
        return;
      }
      const geometry = object.geometry;
      const positions = geometry.attributes.position;
      const indices = geometry.index;
      const worldVertices = new Float32Array(positions.count * 3);
      for (let j = 0; j < positions.count; j++) {
        const v = new Vector3().fromBufferAttribute(positions, j).applyMatrix4(object.matrixWorld);
        worldVertices.set(v.toArray(), j * 3);
      }
      const worldIndices = indices ? Uint32Array.from(indices.array) : Uint32Array.from({ length: positions.count }, (_, j) => j);
      this.addSurface(worldVertices, worldIndices, actor?.name ?? object.name);
    });
    if (northStairs.length === 10) {
      northStairs.sort((a,b) => a.max.y - b.max.y);
      const low = northStairs[0], high = northStairs[9];
      const x0 = low.min.x, x1 = high.max.x, y0 = low.max.y, y1 = high.max.y, z0 = low.min.z, z1 = low.max.z, bottom = low.min.y;
      const vertices = new Float32Array([x0,y0,z0,x0,y0,z1,x1,y1,z1,x1,y1,z0,x0,bottom,z0,x0,bottom,z1,x1,bottom,z1,x1,bottom,z0]);
      this.addSurface(vertices, new Uint32Array([0,1,2,0,2,3,4,7,6,4,6,5,0,4,5,0,5,1,3,2,6,3,6,7,0,3,7,0,7,4,1,5,6,1,6,2]), 'North stairs - smooth walking collision');
      this.proxies.push('North stair 00-09: collision-only slope fitted to tread bounds; rendered meshes unchanged');
    } else if (northStairs.length) throw new Error('North stair collision requires the complete ten-tread flight.');
    this.timings.surfacesMs=performance.now()-started;
  }

  private addSurface(vertices: Float32Array, indices: Uint32Array, name: string): void {
    const collider = this.physics.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED));
    this.architectureHandles.add(collider.handle);
    this.colliderNames.set(collider.handle, name);
    for (let i = 0; i < indices.length; i += 3) {
      const points = [0,1,2].map(j => new Vector3().fromArray(vertices, indices[i+j]*3));
      const triangle = new Triangle(points[0],points[1],points[2]);
      if (triangle.getArea() < 1e-10) continue;
      const reverse = new Triangle(points[2],points[1],points[0]);
      this.tree.addTriangle(triangle); this.tree.addTriangle(reverse);
      this.owners.set(triangle,name); this.owners.set(reverse,name);
      points.forEach(point => this.bounds.expandByPoint(point)); this.triangleCount++;
    }
    this.meshCount++;
  }

  ground(position: Vector3, above: number, below: number): number | undefined {
    const origin = position.clone(); origin.y += above;
    const hit = this.tree.rayIntersect(new Ray(origin, new Vector3(0, -1, 0)));
    if (!hit || hit.distance > above + below || hit.triangle.getNormal(new Vector3()).y < Math.cos(Math.PI * 50 / 180)) return;
    return hit.position.y;
  }

  dispose(): void { this.tree.clear(); this.physics.free(); }

  resolve(capsule: Capsule): { floor: boolean; ceiling: boolean } {
    let floor = false;
    let ceiling = false;
    for (let i = 0; i < 6; i++) {
      const hit = this.tree.capsuleIntersect(capsule);
      if (!hit || hit.depth < 1e-7) break;
      capsule.translate(hit.normal.clone().multiplyScalar(hit.depth + 1e-5));
      if (hit.normal.y > 0.64) floor = true;
      if (hit.normal.y < -0.64) ceiling = true;
    }
    return { floor, ceiling };
  }
}
