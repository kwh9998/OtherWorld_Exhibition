import { DirectionalLight, HemisphereLight, Scene } from 'three';

export function addBasicLighting(scene: Scene): void {
  scene.add(new HemisphereLight(0xf5faf7, 0xa3a898, 2.1));
  const key = new DirectionalLight(0xfff3dd, 3.4);
  key.position.set(-3.5, 7, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -6;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 25;
  key.shadow.normalBias = 0.025;
  key.shadow.bias = -0.0001;
  scene.add(key);
  const fill = new DirectionalLight(0xdce9ee, 0.7);
  fill.position.set(5, 3, -3);
  scene.add(fill);
}
