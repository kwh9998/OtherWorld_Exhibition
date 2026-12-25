import type { SourceTransform } from './loadExhibitionContent';
import { IntroReflections } from './IntroReflections';
import { type Scene, type WebGLRenderer, DoubleSide, Mesh, MeshPhysicalMaterial, Object3D, SRGBColorSpace, type Material, type Texture } from 'three';
import { loadAssetTexture } from '../assets/textures';
import { createAssetGLTFLoader, preloadGLTFs } from '../assets/loaders';
import { fetchAsset } from '../assets/urls';

interface IntroManifest {
  alignment:{AlignmentOrigin:number[];AlignmentForward:number[];AlignmentRight:number[]};
  banners:({name:string;OpacityStrength:number})[];
  arch:{normal:number[];EntranceFrontPlane:number};
  curtains:{name:string;url:string;world_transform?:SourceTransform}[];
  curtainBrightness?:number;curtainEmissive?:number;curtainSeamOverlapCm?:number;wallEmissive?:number;entranceIndirectVisibility?:number;
  title?:{name:string;sourceActor:string;sourceMesh:string;sourceMaterial:string;geometrySource:string;world_transform:SourceTransform;texture:string;textureSize:[number,number];opacity:number;emissive:number;roughness:number;specular:number};
}
const worldVertex=`varying vec3 introWorld;`;
const cm='vec3(introWorld.x,introWorld.z,introWorld.y)*100.0';
const v=(a:number[])=>`vec3(${a.map(n=>n.toFixed(9)).join(',')})`;

/** Shared translation of the saved Unreal Intro treatment. */
export class LocalIntro {
  private materials:Material[]=[];
  private titleTexture?:Texture;
  private readonly planar=new IntroReflections();
  private constructor(private texture:Texture,private manifest:IntroManifest){}
  static async create(architecture:Object3D,content:Object3D,anisotropy:number){
    const response=await fetchAsset('/models/local-intro/manifest.json');if(!response.ok)throw Error('Local Intro assets are unavailable.');
    const manifest=await response.json() as IntroManifest;
    const texture=await loadAssetTexture('/models/local-intro/forest.png');
    // The fixed-view print projection measures V from the image's top, as in Unreal.
    // TextureLoader's default vertical flip would invert every projected forest.
    texture.flipY=false;texture.colorSpace=SRGBColorSpace;texture.anisotropy=anisotropy;
    const layer=new LocalIntro(texture,manifest),loader=createAssetGLTFLoader();
    const assets=await preloadGLTFs(loader,['/models/local-intro/arch.glb',...manifest.curtains.map(c=>c.url)]);
    const replace=async(name:string,url:string)=>{
      const actor=architecture.getObjectByName(name);if(!actor)throw Error(`Missing Intro actor: ${name}`);
      const old=new Map<number,MeshPhysicalMaterial>();actor.traverse(n=>{if(n instanceof Mesh){const ms=Array.isArray(n.material)?n.material:[n.material];ms.forEach((m,i)=>old.set(n.userData.sourceMaterialSlot??i,m as MeshPhysicalMaterial));}});
      const gltf=assets.get(url)!;actor.clear();actor.add(gltf.scene);
      gltf.scene.traverse(n=>{if(n instanceof Mesh){const base=Array.isArray(n.material)?n.material[0]:n.material;const slot=Number(base.name.match(/Slot_(\d+)/)?.[1]??0);n.material=old.get(slot)??old.get(0)!;n.userData.sourceMaterialSlot=slot;n.castShadow=n.receiveShadow=true;}});
      actor.updateWorldMatrix(true,true);return actor;
    };
    const arch=await replace('Boolean','/models/local-intro/arch.glb');
    layer.modify(arch,(m,n)=>{if(n.userData.sourceMaterialSlot===0)layer.print(m,'wall');});
    for(const row of manifest.curtains){const actor=await replace(row.name,row.url);if(row.world_transform){actor.position.fromArray(row.world_transform.translation);actor.quaternion.fromArray(row.world_transform.rotation);actor.scale.fromArray(row.world_transform.scale);actor.updateWorldMatrix(true,true);}layer.modify(actor,m=>{m.side=DoubleSide;m.roughness=.94;layer.print(m,'curtain');});}
    const centre=content.getObjectByName('Hanging cloth - Row 3 - Panel 3');if(centre)centre.removeFromParent();
    // Clone the matching authored cloth before the forest shader is applied.
    // Its existing wind, folds and UV0 already match the saved Unreal title mesh.
    if(manifest.title){
      const row=manifest.title,source=content.getObjectByName(row.geometrySource);if(!source)throw Error('Missing title cloth geometry');
      const title=source.clone(true);title.name=row.name;title.position.fromArray(row.world_transform.translation);title.quaternion.fromArray(row.world_transform.rotation);title.scale.fromArray(row.world_transform.scale);
      title.userData={...title.userData,sourceActor:row.sourceActor,sourceComponent:row.sourceActor+'.StaticMeshComponent0',sourceMesh:row.sourceMesh,worldTransform:row.world_transform,titleTextureSize:row.textureSize};
      const print=await loadAssetTexture(row.texture);print.flipY=false;print.colorSpace=SRGBColorSpace;print.anisotropy=anisotropy;layer.titleTexture=print;
      layer.modify(title,(m,n)=>{n.userData.sourceMaterial=row.sourceMaterial;m.name='MI_MainTitle';m.userData={...m.userData,sourceMaterial:row.sourceMaterial};m.map=print;m.alphaMap=null;m.color.setRGB(1,1,1);m.emissiveMap=print;m.emissive.setRGB(1,1,1);m.emissiveIntensity=row.emissive;m.opacity=row.opacity;m.roughness=row.roughness;m.specularIntensity=row.specular;m.side=DoubleSide;});
      content.add(title);title.updateWorldMatrix(true,true);
    }
    for(const row of manifest.banners){const actor=content.getObjectByName(row.name);if(!actor)throw Error(`Missing forest fabric: ${row.name}`);
      layer.modify(actor,m=>{m.map=texture;m.emissiveMap=null;m.emissive.setRGB(1,1,1);m.emissiveIntensity=1;m.roughness=.92;m.specularIntensity=.08;m.opacity=1;layer.print(m,'fabric',row.OpacityStrength);});
    }
    for(const name of ['Lower atrium floor','Upper gallery floor']){const actor=architecture.getObjectByName(name);if(actor)layer.modify(actor,m=>layer.tint(m));}
    architecture.userData.localIntro={version:4,forestFabrics:manifest.banners.length,titlePanel:manifest.title?.name,titleTextureSize:manifest.title?.textureSize,curtainSeamOverlapCm:manifest.curtainSeamOverlapCm,roundedEntrance:true,curtainBrightness:manifest.curtainBrightness??.68,entranceIndirectVisibility:manifest.entranceIndirectVisibility??1,removedCentre:true,mirroredEdges:true,forestImageTopOrigin:true,ceilingIndirectFill:true,introGloss:true};
    return layer;
  }
  private modify(actor:Object3D,change:(m:MeshPhysicalMaterial,node:Mesh)=>void){actor.traverse(n=>{if(n instanceof Mesh){const customize=(original:Material)=>{const m=original.clone() as MeshPhysicalMaterial;m.onBeforeCompile=original.onBeforeCompile;m.customProgramCacheKey=original.customProgramCacheKey.bind(original);change(m,n);this.materials.push(m);return m;};n.material=Array.isArray(n.material)?n.material.map(customize):customize(n.material);}});}
  private patch(m:MeshPhysicalMaterial,id:string,fragment:(source:string)=>string,header=''){
    const before=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
    m.onBeforeCompile=(shader,renderer)=>{before(shader,renderer);shader.uniforms.introForest={value:this.texture};Object.assign(shader.uniforms,this.planar.uniforms);
      shader.vertexShader=worldVertex+'\n'+shader.vertexShader;
      // Insert immediately after begin_vertex, before the existing wind displacement.
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nintroWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader='varying vec3 introWorld;uniform sampler2D introForest;\n'+header+'\n'+fragment(shader.fragmentShader);
    };m.customProgramCacheKey=()=>key+'-local-intro-'+id;m.needsUpdate=true;
  }
  private print(m:MeshPhysicalMaterial,kind:'wall'|'curtain'|'fabric',opacity=1){
    const a=this.manifest.alignment;
    const projection=`vec3 introCm=${cm};vec3 introRelative=introCm-${v(a.AlignmentOrigin)};
float introDepth=max(dot(introRelative,${v(a.AlignmentForward)}),30.);
vec2 introUV=vec2(.5+dot(introRelative,${v(a.AlignmentRight)})/(2.*introDepth*1.4281480067),.54-introRelative.z/(2.*introDepth*1.4281480067/1.5));
vec2 introSample=1.-abs(fract(introUV*.5)*2.-1.);
vec3 introInk=texture2D(introForest,introSample).rgb;`;
    const mask=kind==='wall'?`float introPlane=dot(introCm,${v(this.manifest.arch.normal)});
float introMask=1.-smoothstep(.25,1.25,abs(introPlane-${this.manifest.arch.EntranceFrontPlane.toFixed(9)}));
introMask*=step(-382.,introCm.z)*step(introCm.z,107.);`:
      kind==='curtain'?`float introMask=smoothstep(0.,.12,dot(normalize(cameraPosition-introWorld),vec3(.1120966,0.,.9936973)));introInk*=${(this.manifest.curtainBrightness??.68).toFixed(4)};`:'float introMask=1.;';
    this.patch(m,kind+'-'+opacity,source=>{
      const block=projection+'\n'+mask;
      if(kind==='fabric'){
        source=source.replace('#include <map_fragment>',`${block}\ndiffuseColor.rgb=introInk;`);
        source=source.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>\nfloat introDensity=1.-dot(introInk,vec3(.2126,.7152,.0722));diffuseColor.a*=clamp((.055+introDensity*.36)*${opacity.toFixed(4)},0.,1.);`);
        source=source.replace('#include <emissivemap_fragment>','totalEmissiveRadiance=introInk*.12;');
      }else{
        source=source.replace('#include <map_fragment>',`#include <map_fragment>\n${block}\ndiffuseColor.rgb=mix(diffuseColor.rgb,introInk*.92,introMask);`);
        source=source.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\ntotalEmissiveRadiance+=introInk*introMask*${kind==='curtain'?(this.manifest.curtainEmissive??.25).toFixed(4):(this.manifest.wallEmissive??.025).toFixed(4)};`);
        // The low-order room probe cannot resolve the doorway recess. Preserve
        // direct lamps while matching its occluded indirect light in Unreal.
        source=source.replace('#include <aomap_fragment>',`#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=mix(1.,${(this.manifest.entranceIndirectVisibility??1).toFixed(4)},introMask);`);
      }
      return source;
    });
  }
  private tint(m:MeshPhysicalMaterial){
    this.patch(m,'green-surfaces-puddle-planar-v2',source=>source.replace('#include <color_fragment>',`#include <color_fragment>
vec3 introCm=${cm};
float introLateral=smoothstep(-800.,-700.,introCm.x)*(1.-smoothstep(250.,350.,introCm.x));
float introTransition=smoothstep(140.,430.,introCm.y)*(1.-smoothstep(1300.,1400.,introCm.y));
float introFloor=1.-smoothstep(1.,3.,abs(introCm.z+360.));
float introCeiling=1.-smoothstep(1.,3.,abs(introCm.z+20.));
float introAmount=clamp(introLateral*introTransition*(introFloor*.7+introCeiling*.65),0.,1.);
float introLum=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
diffuseColor.rgb=mix(diffuseColor.rgb,introLum*vec3(.45,.98,.68),introAmount);
float introGlossMask=clamp(introLateral*introTransition*(introFloor+introCeiling),0.,1.);
vec2 introPoolQ=(introWorld.xz-vec2(-2.4,3.2))/vec2(2.1,1.12);
float introPoolEdge=length(introPoolQ)+(natureFbm(introWorld.xz*2.3)-.5)*.28;
float introPool=(1.-smoothstep(.78,1.04,introPoolEdge))*introFloor*introGlossMask;
float introWet=max(wet,introPool*.94);
diffuseColor.rgb*=mix(1.,.82,introPool);
`).replace('#include <metalnessmap_fragment>',`
// Apply after the original dust/puddle roughness code, preserving dry/wet contrast.
float introSurfaceRoughness=mix(clamp(roughnessFactor,.34,.62),.075,introWet);
introSurfaceRoughness=mix(introSurfaceRoughness,.24,introCeiling);
roughnessFactor=mix(roughnessFactor,introSurfaceRoughness,introGlossMask);
#include <metalnessmap_fragment>
`).replace('#include <clearcoat_normal_fragment_begin>',`
vec3 introFlatNormal=normalize(mat3(viewMatrix)*vec3(0.,introCeiling>.5?-1.:1.,0.));
normal=normalize(mix(normal,introFlatNormal,introGlossMask*max(introWet*.9,introCeiling*.64)));
#include <clearcoat_normal_fragment_begin>
`).replace('#include <lights_fragment_maps>',`vec3 introPreviousIBL=iblIrradiance;
vec3 introPreviousRadiance=radiance;
#include <lights_fragment_maps>
// The captured room supplies reflections only; retain the calibrated diffuse GI.
iblIrradiance=introPreviousIBL;
vec3 introRoomRadiance=radiance-introPreviousRadiance;
if(introPlanarReady>.5&&introGlossMask>.001){
  vec4 introProjected=(introCeiling>.5?introCeilingReflectionMatrix:introFloorReflectionMatrix)*vec4(introWorld,1.);
  vec2 introReflectionUV=introProjected.xy/max(introProjected.w,.0001);
  if(introProjected.w>0.&&all(greaterThan(introReflectionUV,vec2(.015)))&&all(lessThan(introReflectionUV,vec2(.985)))){
    vec3 introWorldNormal=inverseTransformDirection(normal,viewMatrix);
    introReflectionUV+=introWorldNormal.xz*.003;
    vec2 introBlur=vec2(1./768.,1./384.)*mix(mix(4.5,1.1,introWet),6.,introCeiling);
    vec2 introAtlasUV=vec2(introReflectionUV.x,introReflectionUV.y*.5+introCeiling*.5);
    vec3 introMirror=introSoftReflection(introPlanarReflection,introAtlasUV,introBlur*vec2(1.,.5),mix(mix(3.8,1.7,introWet),4.2,introCeiling));
    introRoomRadiance=mix(introRoomRadiance,introMirror*mix(.95,.78,introCeiling),mix(.65,.94,max(introWet,introCeiling)));
  }
}
radiance=introPreviousRadiance+introRoomRadiance*introGlossMask;
#if defined( RE_IndirectDiffuse )
// A material-local diffuse bounce, limited to the Intro slab's downward face.
// Shared floors, slab edges, other rooms and all scene lights remain unchanged.
float introDownFacing=smoothstep(.5,.9,-inverseTransformDirection(normal,viewMatrix).y);
float introCeilingBounce=introLateral*introTransition*introCeiling*introDownFacing;
irradiance+=vec3(.11,.16,.12)*introCeilingBounce;
#endif
`),`
uniform sampler2D introPlanarReflection;
uniform mat4 introFloorReflectionMatrix,introCeilingReflectionMatrix;
uniform float introPlanarReady;
vec3 introSoftReflection(sampler2D source,vec2 uv,vec2 blur,float lod){
  vec3 c=textureLod(source,uv,lod).rgb*.25;
  c+=(textureLod(source,uv+vec2(blur.x,0.),lod).rgb+textureLod(source,uv-vec2(blur.x,0.),lod).rgb+textureLod(source,uv+vec2(0.,blur.y),lod).rgb+textureLod(source,uv-vec2(0.,blur.y),lod).rgb)*.125;
  c+=(textureLod(source,uv+blur,lod).rgb+textureLod(source,uv-blur,lod).rgb+textureLod(source,uv+vec2(blur.x,-blur.y),lod).rgb+textureLod(source,uv+vec2(-blur.x,blur.y),lod).rgb)*.0625;
  return c;
}
`);}
  updateReflections(scene:Scene,renderer:WebGLRenderer,camera:import('three').PerspectiveCamera,time:number){this.planar.update(scene,renderer,camera,time);}
  dispose(){this.planar.dispose();this.texture.dispose();this.titleTexture?.dispose();this.materials.forEach(m=>m.dispose());}
}
