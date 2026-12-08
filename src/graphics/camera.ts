import { PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { InteriorLookControls } from './InteriorLookControls';

export function createInspectionCamera(canvas: HTMLCanvasElement) {
  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(5.6, 3.8, 6.8);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.6, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 2.7;
  controls.maxDistance = 18;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.update();
  const look = new InteriorLookControls(camera, canvas, () => {
    // Keep the inspection target in sync for mode switches and walking from this view.
    controls.target.copy(camera.position).addScaledVector(camera.getWorldDirection(new Vector3()), 3);
  });
  return { camera, controls, look };
}
