import { Vector3 } from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { CollisionWorld } from './CollisionWorld';

const UP = new Vector3(0, 1, 0);

/** Metres, seconds; input and route checks use the same swept-capsule character controller. */
export class WalkMotor {
  readonly radius = 0.24;
  readonly speed = 1.35;
  readonly stepHeight = 0.28;
  readonly capsule = new Capsule();
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly collider: RAPIER.Collider;
  private readonly halfHeight: number;
  grounded = false;
  verticalSpeed = 0;
  recoveries = 0;
  private readonly safeEye = new Vector3();

  constructor(readonly world: CollisionWorld, readonly eyeHeight: number) {
    this.halfHeight = (eyeHeight + 0.12) / 2;
    this.collider = world.physics.createCollider(RAPIER.ColliderDesc.capsule(this.halfHeight - this.radius, this.radius));
    this.controller = world.physics.createCharacterController(0.005);
    this.controller.setSlideEnabled(true);
    this.controller.enableAutostep(this.stepHeight, 0.02, false);
    this.controller.enableSnapToGround(0.32);
    this.controller.setMaxSlopeClimbAngle(50 * Math.PI / 180);
    this.controller.setMinSlopeSlideAngle(52 * Math.PI / 180);
  }

  get eye(): Vector3 { return this.feet.addScaledVector(UP, this.eyeHeight); }
  get feet(): Vector3 { return this.capsule.start.clone().addScaledVector(UP, -this.radius); }

  spawn(eye: Vector3, snap = false): boolean {
    const location = eye.clone();
    if (snap) {
      const floor = this.world.ground(location, 0.1, 10);
      if (floor === undefined) return false;
      location.y = floor + this.eyeHeight + 0.006;
    }
    const feet = location.clone().addScaledVector(UP, -this.eyeHeight);
    this.capsule.set(feet.clone().addScaledVector(UP, this.radius),
      feet.clone().addScaledVector(UP, this.eyeHeight + 0.12 - this.radius), this.radius);
    // Resolve an overlapping source PlayerStart before the sweep controller takes over.
    this.world.resolve(this.capsule);
    this.collider.setTranslation(this.feet.addScaledVector(UP, this.halfHeight));
    this.world.physics.step();
    this.verticalSpeed = 0;
    this.grounded = this.world.ground(this.feet, 0.03, 0.04) !== undefined;
    this.safeEye.copy(this.eye);
    return true;
  }

  step(direction: Vector3, dt: number): void {
    this.verticalSpeed = this.grounded ? -0.5 : Math.max(-20, this.verticalSpeed - 9.81 * dt);
    const desired = direction.clone().setY(0).clampLength(0, 1).multiplyScalar(this.speed * dt);
    desired.y = this.verticalSpeed * dt;
    this.controller.computeColliderMovement(this.collider, desired, undefined, undefined,
      other => this.world.architectureHandles.has(other.handle));
    const corrected = this.controller.computedMovement();
    const translation = this.collider.translation();
    this.collider.setTranslation({ x: translation.x + corrected.x, y: translation.y + corrected.y, z: translation.z + corrected.z });
    const centre = this.collider.translation();
    this.capsule.start.set(centre.x, centre.y - this.halfHeight + this.radius, centre.z);
    this.capsule.end.set(centre.x, centre.y + this.halfHeight - this.radius, centre.z);
    this.grounded = this.controller.computedGrounded();
    if (this.grounded) { this.verticalSpeed = 0; this.safeEye.copy(this.eye); }
    this.world.physics.step();
    if (!Number.isFinite(this.eye.y) || this.feet.y < this.world.bounds.min.y - 3) {
      this.spawn(this.safeEye); this.recoveries++;
    }
  }

  dispose(): void {
    this.world.physics.removeCharacterController(this.controller);
    this.world.physics.removeCollider(this.collider, false);
  }

  collisionNames(): string[] {
    const names = new Set<string>();
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const collision = this.controller.computedCollision(i);
      if (collision?.collider) names.add(this.world.colliderNames.get(collision.collider.handle) ?? 'Unknown');
    }
    return [...names];
  }
}
