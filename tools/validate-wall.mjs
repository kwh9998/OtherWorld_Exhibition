import { readFile, writeFile } from 'node:fs/promises';
import validator from 'gltf-validator';

const url = new URL('../public/models/test_wall.glb', import.meta.url);
const bytes = await readFile(url);
if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
  throw new Error('Invalid GLB header or file length.');
}
const jsonLength = bytes.readUInt32LE(12);
const document = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
if (document.meshes.length !== 1 || document.cameras || document.images || document.animations || document.extensions?.KHR_lights_punctual) {
  throw new Error('Single-wall export contains unexpected scene content.');
}
const report = await validator.validateBytes(new Uint8Array(bytes), { uri: 'test_wall.glb', maxIssues: 0 });
const result = { sizeBytes: bytes.length, glbVersion: 2, validatorVersion: validator.version(),
  meshes: document.meshes.length, nodes: document.nodes.length, materials: document.materials.length,
  triangles: document.accessors[document.meshes[0].primitives[0].indices].count / 3,
  embeddedImages: document.images?.length ?? 0, report };
await writeFile(new URL('../artifacts/test_wall_validation.json', import.meta.url), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ...result, report: report.issues }, null, 2));
if (report.issues.numErrors) process.exitCode = 1;
