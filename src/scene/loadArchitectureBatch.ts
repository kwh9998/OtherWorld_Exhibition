import { repairIntroCeiling } from './repairIntroCeiling';
import { fetchAsset } from '../assets/urls';
import { createAssetGLTFLoader, preloadGLTFs } from '../assets/loaders';
import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ArchitectureMaterials } from '../materials/ArchitectureMaterials';
import { repairCurvedSteps, repairRaisedGalleryFloor } from './repairCurvedSteps';
import { repairRampPassage } from './repairRampPassage';

interface ExportObject {
  id: string;
  name: string;
  source_mesh: string;
  actor_id?: string;
  folder?: string;
  parent_actor?: string | null;
  slots?: {name: string; material: string | null}[];
  effective_materials?: (string | null)[];
  url: string;
  world_transform: { translation: [number, number, number]; rotation: [number, number, number, number]; scale: [number, number, number] };
}

export interface CameraReference {
  playerStart: {translation: [number,number,number]; rotation: [number,number,number,number]; horizontalFov: number};
  atriumCamera: {translation: [number,number,number]; rotation: [number,number,number,number]; horizontalFov: number};
}

export async function loadArchitectureBatch(complete = true, anisotropy = 4, onProgress?:(done:number,total:number)=>void) {
  const response = await fetchAsset(complete ? '/models/architecture/complete/manifest.json' : '/models/architecture/batch_001/manifest.json');
  if (!response.ok) throw new Error(`Architecture manifest returned ${response.status}.`);
  const manifest = await response.json() as { category: string; objects: ExportObject[]; cameraReference?: CameraReference };
  if (manifest.category !== 'architecture' || !manifest.objects.length || new Set(manifest.objects.map(o=>o.id)).size !== manifest.objects.length) throw new Error('Unexpected or duplicated architecture manifest.');
  const sourceMaterials = complete && new URLSearchParams(location.search).get('materials') !== 'plain' ? await ArchitectureMaterials.load(anisotropy) : undefined;
  const assembly = new Group();
  assembly.name = complete ? 'Complete architecture - original world origin' : 'Architecture batch 001 - source world placement';
  const loader = createAssetGLTFLoader();
  let meshes = 0;
  let triangles = 0;
  const cache = new Map<string, Awaited<ReturnType<GLTFLoader['loadAsync']>>>();
  const actors = new Map<string, Group>();
  const prefetched=await preloadGLTFs(loader,manifest.objects.map(o=>o.url),onProgress);
  for (const object of manifest.objects) {
    let gltf = cache.get(object.url);
    if (!gltf) {
      gltf = prefetched.get(object.url)!;
      const parser = gltf.parser;
      gltf.scene.traverse(node => {
        if (!(node instanceof Mesh)) return;
        if (Array.isArray(node.material)) throw new Error('Unexpected grouped material array; verify source slots before applying materials.');
        const association = parser.associations.get(node);
        const primitive = association?.meshes !== undefined && association.primitives !== undefined ? parser.json.meshes[association.meshes].primitives[association.primitives] : undefined;
        const namedSlot = node.material.name.match(/_Slot_(\d+)$/);
        const slot = namedSlot ? Number(namedSlot[1]) : primitive?.material ?? 0;
        node.userData.sourceMaterialSlot = slot;
      });
      cache.set(object.url, gltf);
    }
    const content = gltf.scene.clone(true);
    const actor = new Group();
    actor.name = object.name;
    actor.userData = { sourceActor: object.actor_id ?? object.id, sourceComponent: object.id, sourceMesh: object.source_mesh, folder: object.folder, materialSlots: object.slots, effectiveMaterials: object.effective_materials, category: 'architecture' };
    actor.position.fromArray(object.world_transform.translation);
    actor.quaternion.fromArray(object.world_transform.rotation);
    actor.scale.fromArray(object.world_transform.scale);
    actor.add(content);
    const assignments: Promise<void>[] = [];
    content.traverse(node => {
      if (!(node instanceof Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      meshes++;
      triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
      if (sourceMaterials) {
        const slot = node.userData.sourceMaterialSlot as number;
        if (slot >= (object.slots?.length ?? 1)) throw new Error(`Invalid source material slot ${slot}: ${object.name}`);
        const source = object.effective_materials?.[slot] ?? object.slots?.[slot]?.material ?? null;
        node.userData.sourceMaterial = source;
        assignments.push(sourceMaterials.get(source).then(material => { node.material = material; }));
      }
    });
    await Promise.all(assignments);
    assembly.add(actor);
    actors.set(object.actor_id ?? object.id, actor);
  }
  assembly.updateMatrixWorld(true);
  for (const object of manifest.objects) {
    const parent = object.parent_actor ? actors.get(object.parent_actor) : undefined;
    const actor = actors.get(object.actor_id ?? object.id)!;
    if (parent && parent !== actor) parent.attach(actor);
  }
  repairCurvedSteps(assembly);
  repairRaisedGalleryFloor(assembly);
  if(complete)repairRampPassage(assembly,await sourceMaterials?.get('/Game/Fab/Megascans/Surfaces/Concrete_Slab_segjee0a/Medium/segjee0a_tier_2/Materials/MI_segjee0a.MI_segjee0a'));
  if(complete)repairIntroCeiling(assembly);
  triangles=0;assembly.traverse(o=>{if(o instanceof Mesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
  const bounds = new Box3().setFromObject(assembly);
  if (bounds.isEmpty() || assembly.children.length === 0) throw new Error('Architecture is missing geometry.');
  const wrapper = new Group();
  wrapper.name = complete ? 'World origin - unshifted' : 'Inspection display offset';
  const centre = bounds.getCenter(new Vector3());
  if (!complete) wrapper.position.set(-centre.x, -bounds.min.y, -centre.z);
  wrapper.add(assembly);
  return { wrapper, size: bounds.getSize(new Vector3()), centre: complete ? centre : new Vector3(0,bounds.getSize(new Vector3()).y/2,0), meshes, triangles, objectCount: manifest.objects.length, assetCount: cache.size, cameraReference: manifest.cameraReference,
    materialStatistics: sourceMaterials?.statistics, disposeTextures: () => sourceMaterials?.disposeTextures() };
}
