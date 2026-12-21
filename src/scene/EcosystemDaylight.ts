import { Box3, Mesh, MeshPhysicalMaterial, Vector3, Vector4, type Object3D } from 'three';

/** Wall footprint segments keep the crease shading attached to real geometry. */
function wallFootprints(architecture:Object3D):{segments:Vector4[];widths:number[]}{
  architecture.updateWorldMatrix(true,true);
  const segments:Vector4[]=[],widths:number[]=[];
  architecture.traverse(actor=>{
    if(!/^Left blue room wall /.test(actor.name))return;
    const points:Vector3[]=[],normal=new Vector3();let largest=0;
    actor.traverse(o=>{
      if(!(o instanceof Mesh))return;
      const g=o.geometry,p=g.attributes.position,index=g.index,vertices:Vector3[]=[];
      for(let i=0;i<p.count;i++)vertices.push(new Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld));
      points.push(...vertices);
      for(let i=0;i<(index?.count??p.count);i+=3){
        const a=vertices[index?index.getX(i):i],b=vertices[index?index.getX(i+1):i+1],c=vertices[index?index.getX(i+2):i+2];
        const cross=new Vector3().subVectors(b,a).cross(new Vector3().subVectors(c,a)),area=cross.length();
        if(area>largest&&Math.abs(cross.y)<area*.1){largest=area;normal.copy(cross).normalize();}
      }
    });
    if(!largest)return;
    normal.y=0;normal.normalize();const tangent=new Vector3(-normal.z,0,normal.x);
    let lo=Infinity,hi=-Infinity,near=Infinity,far=-Infinity;
    for(const p of points){const t=p.dot(tangent),n=p.dot(normal);lo=Math.min(lo,t);hi=Math.max(hi,t);near=Math.min(near,n);far=Math.max(far,n);}
    const centre=(near+far)*.5,a=tangent.clone().multiplyScalar(lo).addScaledVector(normal,centre),b=tangent.clone().multiplyScalar(hi).addScaledVector(normal,centre);
    segments.push(new Vector4(a.x,a.z,b.x,b.z));widths.push((far-near)*.5);
  });
  return {segments,widths};
}

/** Soft ceiling bounce confined to the pond gallery's own material instances.
 * No extra shadow maps, textures or camera-dependent exposure changes. */
export function applyEcosystemDaylight(architecture:Object3D,content:Object3D):void {
  const walls=wallFootprints(architecture);
  const ceiling=architecture.getObjectByName('Left blue room ceiling');
  const ceilingY=ceiling?new Box3().setFromObject(ceiling).min.y:3.6;
  const pond=content.children.find(o=>o.userData.category==='water');
  const waterY=pond?new Box3().setFromObject(pond).max.y:0;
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
        shader.uniforms.ecoWalls={value:walls.segments};shader.uniforms.ecoWallWidths={value:walls.widths};
        shader.vertexShader='varying vec3 ecoWorld;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
vec4 ecoVertex=vec4(transformed,1.);
#ifdef USE_BATCHING
ecoVertex=batchingMatrix*ecoVertex;
#endif
#ifdef USE_INSTANCING
ecoVertex=instanceMatrix*ecoVertex;
#endif
ecoWorld=(modelMatrix*ecoVertex).xyz;`);
        shader.fragmentShader=`varying vec3 ecoWorld;
uniform vec4 ecoWalls[${walls.segments.length}];
uniform float ecoWallWidths[${walls.segments.length}];
float ecoWallDistance(vec2 p){
  float d=100.;
  for(int i=0;i<${walls.segments.length};i++){
    vec2 a=ecoWalls[i].xy,b=ecoWalls[i].zw,v=b-a;
    float t=clamp(dot(p-a,v)/max(dot(v,v),.0001),0.,1.);
    d=min(d,max(0.,length(p-a-v*t)-ecoWallWidths[i]));
  }
  return d;
}\n`+shader.fragmentShader;
        const lift=kind==='ceiling'?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.76,.74),.48);':
          kind==='concrete'?'diffuseColor.rgb=mix(diffuseColor.rgb*1.3,vec3(.43,.46,.41),.22);':
          kind==='timber'?'diffuseColor.rgb=mix(diffuseColor.rgb*1.2,vec3(.68,.59,.42),.22);':
          'float ecoLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));diffuseColor.rgb=mix(vec3(ecoLuma),diffuseColor.rgb,.82);';
        // Insert after all source map adjustments, including the animated algae.
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\n${lift}`);
        const bounce=kind==='ceiling'?'2.7,2.9,2.8':kind==='concrete'?'2.4,2.6,2.35':kind==='timber'?'2.5,2.65,2.35':'2.1,2.3,2.0';
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\nirradiance+=vec3(${bounce});\n#endif`);
        const contact=kind==='concrete'?`min(abs(ecoWorld.y-${waterY.toFixed(4)}),abs(ecoWorld.y-${ceilingY.toFixed(4)}))`:'ecoWallDistance(ecoWorld.xz)';
        // Apply only to indirect light: retain real direct highlights and use the
        // existing GTAO for local detail rather than darkening the whole room.
        shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
float ecoContact=1.-smoothstep(0.,${kind==='ceiling'?'.48':'.32'},${contact});
float ecoVisibility=1.-${kind==='timber'?'.12':'.38'}*ecoContact;
reflectedLight.indirectDiffuse*=ecoVisibility;
reflectedLight.indirectSpecular*=ecoVisibility;`);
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
