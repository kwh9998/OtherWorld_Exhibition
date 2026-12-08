import { BoxGeometry, Color, EdgesGeometry, Fog, GridHelper, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, PlaneGeometry, Scene } from 'three';
import { addBasicLighting } from '../graphics/lighting';

export function createScene(): Scene {
  const scene = new Scene();
  scene.background = new Color('#e8e9e5');
  scene.fog = new Fog('#e8e9e5', 14, 35);
  addBasicLighting(scene);

  const cube = new Mesh(
    new BoxGeometry(1.6, 1.6, 1.6),
    new MeshStandardMaterial({ color: '#437d69', roughness: 0.6, metalness: 0.03 }),
  );
  cube.name = 'Temporary inspection cube';
  cube.position.y = 0.8;
  cube.rotation.y = Math.PI / 10;
  cube.castShadow = true;
  cube.receiveShadow = true;
  cube.add(new LineSegments(new EdgesGeometry(cube.geometry), new LineBasicMaterial({ color: '#224f40', transparent: true, opacity: 0.18 })));
  scene.add(cube);

  const floor = new Mesh(new PlaneGeometry(80, 80), new MeshStandardMaterial({ color: '#e0e2db', roughness: 0.95 }));
  floor.name = 'Temporary inspection ground';
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new GridHelper(30, 30, '#a3afa4', '#b9c2b7');
  grid.name = 'Temporary inspection grid';
  grid.position.y = 0.002;
  grid.material.transparent = true;
  grid.material.opacity = 0.24;
  scene.add(grid);
  return scene;
}
