import { Mesh, type Camera, type Material, type Object3D, type Scene, type WebGLRenderer } from 'three';

/** Give input, loading animations and browser watchdog messages a turn. */
export function yieldToBrowser():Promise<void>{
  const scheduler=(globalThis as typeof globalThis & {scheduler?:{yield?:()=>Promise<void>}}).scheduler;
  return scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0));
}

/** Compile with the real output target and lights, one mesh variant at a time. */
export async function prepareScene(renderer:WebGLRenderer,root:Object3D,camera:Camera,scene:Scene):Promise<void>{
  const meshes:Mesh[]=[];root.traverseVisible(o=>{if(o instanceof Mesh)meshes.push(o);});
  await prepareMeshes(renderer,meshes,camera,scene);
}

/** Parallelize distinct materials without changing a material's active variant
 * while Three's completion check is still waiting for that variant. */
export async function prepareMeshes(renderer:WebGLRenderer,meshes:Mesh[],camera:Camera,scene:Scene):Promise<void>{
  let pending:Promise<unknown>[]=[];const busy=new Set<Material>();
  const flush=async()=>{await Promise.all(pending);pending=[];busy.clear();await yieldToBrowser();};
  for(const mesh of meshes){
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    if(pending.length>=4||materials.some(m=>busy.has(m)))await flush();
    materials.forEach(m=>busy.add(m));pending.push(renderer.compileAsync(mesh,camera,scene));
  }
  if(pending.length)await flush();
}
