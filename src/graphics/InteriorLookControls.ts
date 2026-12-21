import { Euler, MathUtils, PerspectiveCamera } from 'three';

/** Interior inspection turns the view without moving the eye through the room. */
export class InteriorLookControls {
  private active = false;
  private pointerId: number | undefined;
  private lastX = 0;
  private lastY = 0;
  private readonly angles = new Euler(0, 0, 0, 'YXZ');

  constructor(private readonly camera: PerspectiveCamera, private readonly canvas: HTMLCanvasElement,
    private readonly onChange: () => void) {
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('lostpointercapture', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('blur', this.cancelDrag);
  }

  get enabled(): boolean { return this.active; }
  set enabled(value: boolean) {
    this.cancelDrag();
    this.active = value;
    this.canvas.style.cursor = value ? 'grab' : '';
  }

  private readonly onDown = (event: PointerEvent) => {
    if(event.pointerType==='touch'&&this.canvas.dataset.touchWalking==='true')return;
    if (!this.active || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    this.pointerId = event.pointerId;
    this.lastX = event.clientX; this.lastY = event.clientY;
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.style.cursor = 'grabbing';
  };

  private readonly onMove = (event: PointerEvent) => {
    if (!this.active || event.pointerId !== this.pointerId) return;
    if (event.buttons === 0) { this.cancelDrag(); return; }
    const dx = event.clientX - this.lastX, dy = event.clientY - this.lastY;
    this.lastX = event.clientX; this.lastY = event.clientY;
    this.turnBy(dx,dy);
  };

  turnBy(dx:number,dy:number,sensitivity=.0015):void {
    this.angles.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.angles.y = MathUtils.euclideanModulo(this.angles.y - dx * sensitivity + Math.PI, Math.PI * 2) - Math.PI;
    this.angles.x = MathUtils.clamp(this.angles.x - dy * sensitivity, -Math.PI * 4 / 9, Math.PI * 4 / 9);
    this.angles.z = 0;
    this.camera.quaternion.setFromEuler(this.angles);
    this.onChange();
  }

  private readonly onUp = (event: PointerEvent) => {
    if (event.pointerId === this.pointerId) this.cancelDrag();
  };

  private readonly cancelDrag = () => {
    const id = this.pointerId;
    this.pointerId = undefined;
    if (id !== undefined && this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    if (this.active) this.canvas.style.cursor = 'grab';
  };

  private readonly onWheel = (event: WheelEvent) => {
    if (!this.active) return;
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.canvas.clientHeight : 1);
    const fov = MathUtils.clamp((this.camera.userData.horizontalFov ?? 90) * Math.exp(MathUtils.clamp(pixels, -500, 500) * 0.001), 45, 110);
    this.camera.userData.horizontalFov = fov;
    this.camera.fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) / this.camera.aspect) * 180 / Math.PI;
    this.camera.updateProjectionMatrix();
    this.onChange();
  };

  dispose(): void {
    this.enabled = false;
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.canvas.removeEventListener('lostpointercapture', this.onUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.cancelDrag);
  }
}
