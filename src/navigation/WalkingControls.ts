import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CollisionWorld } from './CollisionWorld';
import { WalkMotor } from './WalkMotor';
import { MobileWalkingInput } from './MobileWalkingInput';
import type { InteriorLookControls } from '../graphics/InteriorLookControls';

// Lift only the viewpoint; keep the existing character capsule and floor clearance.
export const CAMERA_HEIGHT_OFFSET = 0.25;

export class WalkingControls {
  readonly motor: WalkMotor;
  private readonly panel = document.createElement('div');
  private readonly modeButton = document.createElement('button');
  private readonly startButton = document.createElement('button');
  private readonly hereButton = document.createElement('button');
  private readonly hint = document.createElement('span');
  private readonly keys = new Set<string>();
  private walking = false;
  private paused = false;
  private readingPanelOpen=false;
  private readingLook=false;
  private readingOrbit=false;
  private readingView='';
  private lastTime = 0;
  private accumulator = 0;
  private gaitPhase=0;
  private gaitWeight=0;
  private gaitPace=0;
  private readonly reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  private orbitPosition = new Vector3();
  private orbitTarget = new Vector3();
  private orbitQuaternion = new Quaternion();
  private orbitFov = 110;
  private readonly startEye: Vector3;
  private readonly startTarget: Vector3;
  private readonly mobile?:MobileWalkingInput;

  constructor(private readonly camera: PerspectiveCamera, private readonly orbit: OrbitControls,
    private readonly look: InteriorLookControls,
    private readonly canvas: HTMLCanvasElement, world: CollisionWorld, private readonly container: HTMLElement,
    private readonly viewSelector: HTMLSelectElement, startEye: Vector3, startTarget: Vector3, private readonly walkingFov: number) {
    this.startEye = startEye.clone(); this.startTarget = startTarget.clone();
    const floor = world.ground(this.startEye, 0.01, 3);
    const eyeHeight = floor === undefined ? 1.6 : Math.max(1.2, Math.min(1.75, this.startEye.y - floor));
    this.motor = new WalkMotor(world, eyeHeight);
    this.motor.spawn(this.startEye);
    if(matchMedia('(pointer: coarse)').matches)this.mobile=new MobileWalkingInput(canvas,
      ()=>this.walking&&!this.paused&&!this.readingPanelOpen&&!document.hidden&&this.container.dataset.exhibitPanel!=='open'&&this.container.dataset.openingState==='exploring',
      (dx,dy)=>this.look.turnBy(dx,dy,.003));
    canvas.tabIndex=0;
    this.panel.className = 'navigation-panel';
    this.panel.setAttribute('aria-label', 'Navigation controls');
    this.modeButton.type = this.startButton.type = this.hereButton.type = 'button';
    this.modeButton.textContent = 'Walk through';
    this.modeButton.addEventListener('click', this.toggleMode);
    this.startButton.textContent = 'Return to entrance';
    this.startButton.addEventListener('click', this.reset);
    this.hereButton.textContent = 'Walk from this view';
    this.hereButton.addEventListener('click', this.walkFromView);
    this.panel.append(this.modeButton, this.hereButton, this.startButton, this.hint);
    document.querySelector('#app')!.append(this.panel);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearInput);
    document.addEventListener('visibilitychange', this.clearInput);
    canvas.addEventListener('click', this.onCanvasClick);
    canvas.addEventListener('exhibit-resume-walking', this.onResumeWalking);
    viewSelector.addEventListener('change', this.onViewChange);
    this.container.dataset.collisionMeshes = String(world.meshCount);
    this.container.dataset.collisionTriangles = String(world.triangleCount);
    this.setWalking(false);
    if(new URLSearchParams(location.search).get('mode')!=='orbit'&&viewSelector.value!=='overview')this.walkFromView();
  }

  private readonly clearInput = () => { this.keys.clear();this.mobile?.reset();this.lastTime = 0; this.accumulator = 0; };
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if(document.querySelector<HTMLElement>('#app')?.inert)return;
    if(this.readingPanelOpen)return;
    if (event.code==='Escape'&&this.walking&&this.container.dataset.exhibitPanel!=='open') {event.preventDefault();this.paused=!this.paused;this.clearInput();this.syncWalkingLook();return;}
    const target=event.target as HTMLElement|null;
    if (this.container.dataset.exhibitPanel==='open' || event.ctrlKey || event.metaKey || event.altKey || target?.isContentEditable || target?.closest('input,textarea,select')) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      if(!this.walking)this.walkFromView();if(!this.walking||this.paused)return;
      event.preventDefault();this.keys.add(event.code);
    }
  };
  private readonly onKeyUp = (event: KeyboardEvent) => { this.keys.delete(event.code); };
  private readonly onCanvasClick = () => {if(this.mobile&&!this.paused)return;if(!this.readingPanelOpen&&this.walking&&this.container.dataset.exhibitPanel!=='open')this.onResumeWalking();};
  private readonly onResumeWalking = () => {if(this.readingPanelOpen)return;this.clearInput();this.paused=false;this.syncWalkingLook();this.canvas.focus({preventScroll:true});};
  private syncWalkingLook():void {
    const active=this.walking&&!this.paused&&!this.readingPanelOpen&&this.container.dataset.exhibitPanel!=='open'&&!document.hidden;
    if(this.walking&&this.look.enabled!==active)this.look.enabled=active;
    this.container.dataset.pointerLocked='false';this.container.dataset.walkingPaused=String(this.paused);
    if(this.walking)this.hint.textContent=this.paused?'Paused - click the scene to continue':'WASD to walk | Drag to look | Hold a plant to play video | Esc to pause';
  }
  private readonly toggleMode = () => { this.setWalking(!this.walking); };
  private readonly onViewChange = () => {
    this.clearInput();
    if(this.viewSelector.value==='overview'){this.setWalking(false,true);return;}
    this.walkFromView();this.canvas.focus({preventScroll:true});
  };
  private readonly walkFromView = () => {
    const eye = this.camera.position.clone(), orientation = this.camera.quaternion.clone();
    if (this.motor.world.ground(eye, 0.01, 3) === undefined) {
      this.hint.textContent = 'Choose an interior viewpoint close to a floor before walking.'; return;
    }
    this.setWalking(true);
    this.motor.spawn(eye, true);
    this.camera.position.copy(this.motor.eye).addScaledVector(new Vector3(0,1,0),CAMERA_HEIGHT_OFFSET); this.camera.quaternion.copy(orientation);
    this.publish();
  };
  private readonly reset = () => {
    if (!this.walking) this.setWalking(true);
    this.motor.spawn(this.startEye);
    this.gaitPhase=this.gaitWeight=this.gaitPace=0;
    this.camera.position.copy(this.motor.eye);this.camera.position.y+=CAMERA_HEIGHT_OFFSET;
    this.camera.lookAt(this.startTarget.clone().add(new Vector3(0,CAMERA_HEIGHT_OFFSET,0)));
    this.clearInput(); this.publish();
  };

  private setWalking(enabled: boolean,preserveView=false): void {
    this.clearInput();this.paused=false;
    this.gaitPhase=this.gaitWeight=this.gaitPace=0;
    if (enabled) {
      this.orbitPosition.copy(this.camera.position); this.orbitTarget.copy(this.orbit.target);
      this.orbitQuaternion.copy(this.camera.quaternion);
      this.orbitFov = this.camera.userData.horizontalFov;
      this.camera.userData.horizontalFov = this.walkingFov;
      this.motor.spawn(this.startEye);
      this.camera.position.copy(this.motor.eye);this.camera.position.y+=CAMERA_HEIGHT_OFFSET;
      this.camera.lookAt(this.startTarget.clone().add(new Vector3(0,CAMERA_HEIGHT_OFFSET,0)));
    } else if (this.walking&&!preserveView) {
      this.camera.position.copy(this.orbitPosition); this.orbit.target.copy(this.orbitTarget);
      this.camera.quaternion.copy(this.orbitQuaternion);
      this.camera.userData.horizontalFov = this.orbitFov;
    }
    this.camera.fov = 2 * Math.atan(Math.tan(this.camera.userData.horizontalFov * Math.PI / 360) / this.camera.aspect) * 180 / Math.PI;
    this.camera.updateProjectionMatrix();
    this.walking = enabled;
    this.canvas.dataset.touchWalking=String(!!this.mobile&&enabled);
    this.orbit.enabled = false;
    this.look.enabled = false;
    if(document.pointerLockElement===this.canvas)document.exitPointerLock();
    this.viewSelector.disabled = false;
    this.hereButton.hidden = enabled;
    this.modeButton.textContent = enabled ? 'Inspect views' : 'Walk through';
    this.hint.textContent = enabled ? 'Click the scene · WASD to walk · Esc to pause' : 'Drag to orbit · Scroll to zoom · Right-drag to pan';
    document.querySelector('.control-hint')!.textContent = enabled ? 'Walking speed 1.35 m/s · Collision enabled' : 'Orbit inspection · No collision';
    this.container.dataset.navigationMode = enabled ? 'walk' : 'orbit';
    this.container.dataset.horizontalFov = String(this.camera.userData.horizontalFov);
    if (!enabled) this.configureInspection();
    else {this.container.dataset.lookMode = 'walking';this.syncWalkingLook();}
    this.publish();
  }

  private configureInspection(): void {
    const overview = this.viewSelector.value === 'overview';
    this.orbit.enabled = overview;
    this.look.enabled = !overview;
    this.hint.textContent = overview ? 'Drag to orbit · Scroll to zoom · Right-drag to pan' : 'Drag to look around · Scroll to zoom · Camera stays in place';
    document.querySelector('.control-hint')!.textContent = overview ? 'Orbit inspection · No collision' : 'Interior inspection · Drag to look around';
    this.container.dataset.lookMode = overview ? 'orbit' : 'interior';
    if(this.readingPanelOpen){this.orbit.enabled=false;this.look.enabled=false;}
  }

  /** Suspend input without touching the camera, motor or visitor's pause state. */
  setReadingPanelOpen(open:boolean):void {
    if(open===this.readingPanelOpen)return;
    if(open){this.readingLook=this.look.enabled;this.readingOrbit=this.orbit.enabled;this.readingView=this.viewSelector.value;}
    this.readingPanelOpen=open;this.clearInput();
    if(open){this.look.enabled=false;this.orbit.enabled=false;}
    else if(this.walking)this.syncWalkingLook();
    else if(this.viewSelector.value!==this.readingView)this.configureInspection();
    else{this.look.enabled=this.readingLook;this.orbit.enabled=this.readingOrbit;}
  }

  update(time: number): void {
    this.mobile?.sync();
    if(this.walking)this.syncWalkingLook();
    if (!this.walking || this.paused || this.readingPanelOpen || document.hidden || this.container.dataset.exhibitPanel==='open') { this.clearInput();this.lastTime = time; this.publish(); return; }
    const delta = this.lastTime ? Math.min(0.1, Math.max(0, (time - this.lastTime) / 1000)) : 0;
    this.lastTime = time; this.accumulator += delta;
    const forward = this.camera.getWorldDirection(new Vector3()).setY(0).normalize();
    const right = forward.clone().cross(new Vector3(0, 1, 0));
    const down = (...codes: string[]) => codes.some(code => this.keys.has(code)) ? 1 : 0;
    const direction = forward.multiplyScalar(down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown')+(this.mobile?.movement.y??0))
      .addScaledVector(right, down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft')+(this.mobile?.movement.x??0)).clampLength(0, 1);
    const before=this.motor.eye;let simulated=0;
    while (this.accumulator >= 1 / 120) { this.motor.step(direction, 1 / 120); this.accumulator -= 1 / 120;simulated+=1/120; }
    const eye=this.motor.eye,distance=Math.hypot(eye.x-before.x,eye.z-before.z);
    // Drive the gait from actual grounded travel, so pressing into a wall does
    // not bob the view. One 1.46 m stride contains two alternating footsteps.
    if(simulated>0)this.gaitPace=this.motor.grounded&&distance/simulated>.03?Math.min(1,distance/simulated/this.motor.speed):0;
    const target=this.reducedMotion.matches?0:this.gaitPace;
    this.gaitWeight+=(target-this.gaitWeight)*(1-Math.exp(-delta*12));
    if(this.motor.grounded&&!this.reducedMotion.matches)this.gaitPhase=(this.gaitPhase+distance*2*Math.PI/1.46)%(2*Math.PI);
    this.camera.position.copy(eye);
    this.camera.position.y+=CAMERA_HEIGHT_OFFSET;
    if(!this.reducedMotion.matches){
      // Camera-only offsets: collision, look direction and artwork picking keep
      // their existing controls. Smoothly settle back when movement stops.
      this.camera.position.y+=Math.cos(this.gaitPhase*2)*.018*this.gaitWeight;
      this.camera.position.addScaledVector(right,Math.sin(this.gaitPhase)*.014*this.gaitWeight);
    }
    this.publish();
  }

  private publish(): void {
    this.container.dataset.cameraPosition = JSON.stringify(this.camera.position.toArray());
    this.container.dataset.horizontalFov = String(this.camera.userData.horizontalFov);
    this.container.dataset.grounded = String(this.motor.grounded);
    this.container.dataset.eyeHeight = String(this.motor.eyeHeight);
    this.container.dataset.recoveries = String(this.motor.recoveries);
  }

  dispose(): void {
    this.mobile?.dispose();delete this.canvas.dataset.touchWalking;
    window.removeEventListener('keydown', this.onKeyDown); window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearInput); document.removeEventListener('visibilitychange', this.clearInput);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    this.canvas.removeEventListener('exhibit-resume-walking', this.onResumeWalking);
    this.viewSelector.removeEventListener('change', this.onViewChange);
    this.modeButton.removeEventListener('click', this.toggleMode); this.startButton.removeEventListener('click', this.reset);
    this.hereButton.removeEventListener('click', this.walkFromView);
    this.panel.remove();this.motor.dispose();this.motor.world.dispose();
  }
}
