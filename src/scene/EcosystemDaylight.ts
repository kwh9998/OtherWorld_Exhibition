import { Mesh, MeshPhysicalMaterial, type Object3D } from 'three';

/** Soft ceiling bounce confined to the pond gallery's own material instances.
 * No extra shadow maps, textures or camera-dependent exposure changes. */
export function applyEcosystemDaylight(architecture:Object3D,content:Object3D):void {
  const copies=new Map<string,MeshPhysicalMaterial>();
  const treat=(root:Object3D,kind:'ceiling'|'concrete'|'timber'|'pond')=>root.traverse(o=>{
    if(!(o instanceof Mesh))return;
    const copy=(source:MeshPhysicalMaterial)=>{
      if(!(source instanceof MeshPhysicalMaterial))return source;
      const id=source.uuid+kind;let material=copies.get(id);if(material)return material;
      // Pond materials are already unique and are retained by the reflection
      // capture; preserve that identity so its environment map reaches the mesh.
      material=kind==='pond'?source:source.clone();const before=source.onBeforeCompile.bind(source),key=source.customProgramCacheKey();
      material.onBeforeCompile=(shader,renderer)=>{
        before(shader,renderer);
        const lift=kind==='ceiling'?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.76,.74),.48);':
          kind==='concrete'?'diffuseColor.rgb=mix(diffuseColor.rgb*1.3,vec3(.43,.46,.41),.22);':
          kind==='timber'?'diffuseColor.rgb=mix(diffuseColor.rgb*1.2,vec3(.68,.59,.42),.22);':
          'float ecoLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));diffuseColor.rgb=mix(vec3(ecoLuma),diffuseColor.rgb,.82);';
        // Insert after all source map adjustments, including the animated algae.
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\n${lift}`);
        const bounce=kind==='ceiling'?'3.8,4.1,3.9':kind==='concrete'?'3.2,3.5,3.1':kind==='timber'?'3.3,3.5,3.1':'2.8,3.1,2.7';
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\nirradiance+=vec3(${bounce});\n#endif`);
      };
      material.customProgramCacheKey=()=>key+'-ecosystem-daylight-'+kind;
      material.name=source.name+' - ecosystem daylight';copies.set(id,material);return material;
    };
    o.material=Array.isArray(o.material)?o.material.map(m=>copy(m as MeshPhysicalMaterial)):copy(o.material as MeshPhysicalMaterial);
  });
  architecture.traverse(o=>{
    if(o.name==='Left blue room ceiling')treat(o,'ceiling');
    else if(/^Left blue room wall /.test(o.name))treat(o,'concrete');
    else if(/^Water gallery - (straight timber boardwalk|entry and exit thresholds)/.test(o.name))treat(o,'timber');
  });
  for(const actor of content.children)if(actor.userData.category==='water')treat(actor,'pond');
}
