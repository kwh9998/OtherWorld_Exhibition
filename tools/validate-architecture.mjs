import { readFile, writeFile } from 'node:fs/promises';
import validator from 'gltf-validator';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Box3, Group, Vector3, Mesh } from 'three';

const root = new URL('../public/models/architecture/batch_001/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
if (manifest.objects.length !== 6 || new Set(manifest.objects.map(o => o.id)).size !== 6) throw new Error('Unexpected selection or duplicate IDs');
const results = [];
for (const object of manifest.objects) {
  const file = object.url.split('/').at(-1);
  const bytes = await readFile(new URL(file, root));
  if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) throw new Error(`Invalid GLB: ${file}`);
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  if (json.meshes.length !== 1 || json.cameras || json.images || json.animations || json.extensions?.KHR_lights_punctual) throw new Error(`Excluded content in ${file}`);
  const validation = await validator.validateBytes(new Uint8Array(bytes), { uri: file, maxIssues: 0 });
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const instance = new Group();
  instance.add(gltf.scene);
  instance.position.fromArray(object.world_transform.translation);
  instance.quaternion.fromArray(object.world_transform.rotation);
  instance.scale.fromArray(object.world_transform.scale);
  instance.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(instance);
  const centre = bounds.getCenter(new Vector3()).toArray();
  const extent = bounds.getSize(new Vector3()).multiplyScalar(0.5).toArray();
  const maxBoundsErrorMetres = Math.max(...centre.map((n,i)=>Math.abs(n-object.expected_world_bounds.center[i])), ...extent.map((n,i)=>Math.abs(n-object.expected_world_bounds.extent[i])));
  let triangles = 0;
  gltf.scene.traverse(node => { if(node instanceof Mesh) triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3; });
  const result = {name: object.name, file, bytes: bytes.length, triangles, centre, extent, maxBoundsErrorMetres, issues: validation.issues};
  results.push(result);
  if (validation.issues.numErrors || maxBoundsErrorMetres > 0.0001) {
    await writeFile(new URL('../artifacts/architecture_batch_001_validation.json', import.meta.url), JSON.stringify(results,null,2));
    throw new Error(`Validation/placement failed: ${object.name} (bounds error ${maxBoundsErrorMetres}m)`);
  }
}
const summary = {objects:results.length, totalBytes:results.reduce((s,r)=>s+r.bytes,0), triangles:results.reduce((s,r)=>s+r.triangles,0),
  errors:results.reduce((s,r)=>s+r.issues.numErrors,0), warnings:results.reduce((s,r)=>s+r.issues.numWarnings,0),
  maxBoundsErrorMetres:Math.max(...results.map(r=>r.maxBoundsErrorMetres)), results};
await writeFile(new URL('../artifacts/architecture_batch_001_validation.json', import.meta.url), JSON.stringify(summary,null,2));
console.log(JSON.stringify({...summary, results:results.map(r=>({name:r.name, bytes:r.bytes, triangles:r.triangles,boundsError:r.maxBoundsErrorMetres,errors:r.issues.numErrors,warnings:r.issues.numWarnings}))},null,2));
