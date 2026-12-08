import { assetUrl } from '../assets/urls';
import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadInspectionWall() {
  const gltf = await new GLTFLoader().loadAsync(assetUrl('/models/test_wall.glb'));
  const originalBounds = new Box3().setFromObject(gltf.scene);
  if (originalBounds.isEmpty()) throw new Error('The exported wall contains no renderable geometry.');

  // A presentation wrapper centres the view; source geometry and node transforms stay intact.
  const wrapper = new Group();
  wrapper.name = 'Inspection display offset';
  wrapper.add(gltf.scene);
  const centre = originalBounds.getCenter(new Vector3());
  wrapper.position.set(-centre.x, -originalBounds.min.y, -centre.z);
  let meshes = 0;
  let triangles = 0;
  gltf.scene.traverse(object => {
    if (!(object instanceof Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
    meshes++;
    triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
  });
  if (meshes !== 1) throw new Error(`Expected one wall mesh, received ${meshes}.`);
  return { wrapper, size: originalBounds.getSize(new Vector3()), meshes, triangles };
}
