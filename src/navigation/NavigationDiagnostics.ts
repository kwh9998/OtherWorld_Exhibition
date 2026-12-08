import { Ray, Vector3 } from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { WalkMotor } from './WalkMotor';
import type { CollisionWorld } from './CollisionWorld';

declare global {
  interface Window { __exhibitionNavigation?: { world: CollisionWorld; motor: WalkMotor; camera: import('three').PerspectiveCamera; orbit: import('three/addons/controls/OrbitControls.js').OrbitControls; architecture: import('three').Object3D; artworks?: import('three').Object3D; content?:import('three').Object3D; interactions?:import('../interactions/ExhibitionInteractions').ExhibitionInteractions; projection?:import('../media/WallProjection').WallProjection } }
}

/** Development-only deterministic route checks. Uses identical physics to keyboard navigation. */
export function checkRoute(start: number[], points: number[][], eyeHeight = 1.3243132340784016) {
  const world = window.__exhibitionNavigation?.world;
  if (!world) throw new Error('Development navigation world is unavailable.');
  const motor = new WalkMotor(world, eyeHeight);
  const supported = motor.spawn(new Vector3().fromArray(start), true);
  const samples = [motor.eye.toArray()];
  let minY = motor.eye.y, maxY = motor.eye.y, steps = 0;
  const checkpoints = [];
  for (const point of points) {
    const target = new Vector3().fromArray(point);
    let stalled = 0;
    for (let i = 0; i < 120 * 90; i++) {
      const direction = target.clone().sub(motor.eye).setY(0);
      if (direction.length() < 0.045) break;
      direction.normalize();
      const previous = motor.eye;
      motor.step(direction, 1 / 120); steps++;
      minY = Math.min(minY, motor.eye.y); maxY = Math.max(maxY, motor.eye.y);
      if (steps % 60 === 0) samples.push(motor.eye.toArray());
      if (motor.eye.clone().sub(previous).setY(0).length() < 1e-5) stalled++; else stalled = 0;
      if (stalled > 120) break;
    }
    const distance = target.clone().sub(motor.eye).setY(0).length();
    checkpoints.push({ target: point, eye: motor.eye.toArray(), horizontalError: distance, reached: distance < 0.06, contacts: motor.collisionNames() });
    if (distance >= 0.06) break;
  }
  samples.push(motor.eye.toArray());
  const result = { supported, checkpoints, minY, maxY, recoveries: motor.recoveries, samples, simulatedSeconds: steps / 120 };
  motor.dispose();
  return result;
}

export function groundGrid(y: number, x0: number, x1: number, z0: number, z1: number, spacing = 0.5) {
  const world = window.__exhibitionNavigation!.world;
  const cells = [];
  for (let z = z0; z <= z1; z += spacing) for (let x = x0; x <= x1; x += spacing) {
    const position = new Vector3(x, y, z);
    const floor = world.ground(position, 0, 8);
    if (floor !== undefined) cells.push([x, floor, z]);
  }
  return cells;
}

export function probe(x: number, z: number) {
  const world = window.__exhibitionNavigation!.world;
  const triangles: import('three').Triangle[] = [];
  const ray = new Ray(new Vector3(x, 5, z), new Vector3(0, -1, 0));
  world.tree.getRayTriangles(ray, triangles);
  return triangles.flatMap(t => {
    const hit = ray.intersectTriangle(t.a, t.b, t.c, true, new Vector3());
    return hit ? [{ y: hit.y, normal: t.getNormal(new Vector3()).toArray(), actor: world.owners.get(t) }] : [];
  }).sort((a,b) => b.y - a.y);
}

export function walkableGrid() {
  const world = window.__exhibitionNavigation!.world, eyeHeight = window.__exhibitionNavigation!.motor.eyeHeight;
  const cells: number[][] = [];
  for (let z = -22; z <= 22; z += 0.5) for (let x = -37; x <= 29; x += 0.5) {
    const floor = world.ground(new Vector3(x, 3.1, z), 0, 7);
    if (floor === undefined) continue;
    const capsule = new Capsule(new Vector3(x,floor+0.246,z),new Vector3(x,floor+eyeHeight+0.12-0.24,z),0.24);
    world.resolve(capsule);
    if (Math.hypot(capsule.start.x-x,capsule.start.z-z) > 0.03 || Math.abs(capsule.start.y-(floor+0.246)) > 0.2) continue;
    cells.push([x,floor,z]);
  }
  return cells;
}
