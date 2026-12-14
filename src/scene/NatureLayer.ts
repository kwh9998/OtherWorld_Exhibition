import { BatchedMesh, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, NoColorSpace, Object3D, RepeatWrapping, SRGBColorSpace, Texture, Vector3, type Material } from 'three';
import { fetchAsset } from '../assets/urls';
import { loadAssetTexture } from '../assets/textures';
import { createAssetGLTFLoader } from '../assets/loaders';

interface Surface {name:string;parameters:Record<string,number>;tint:[number,number,number]}
interface Banner {name:string;parameters:Record<string,number>;direction:[number,number,number]}
interface Manifest {floors:Surface[];banners:Banner[];leaves:{url:string;floor:string;triangles:number}[];textures:Record<string,string>}

// World coordinates include Three's batching/instancing transforms. All pattern
// dimensions remain Unreal centimetres, independent of the source mesh UVs.
const worldVertex=`
vec4 naturePosition=vec4(transformed,1.);
#ifdef USE_BATCHING
naturePosition=batchingMatrix*naturePosition;
#endif
#ifdef USE_INSTANCING
naturePosition=instanceMatrix*naturePosition;
#endif
natureWorld=(modelMatrix*naturePosition).xyz;
`;
const noise=`
float natureHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float natureNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(natureHash(i),natureHash(i+vec2(1,0)),f.x),mix(natureHash(i+vec2(0,1)),natureHash(i+1.),f.x),f.y);}
float natureFbm(vec2 p){return .57*natureNoise(p)+.285*natureNoise(p*2.03+17.13)+.1425*natureNoise((p*2.03+17.13)*2.03+17.13);}
`;
const literal=(v:number)=>Number(v).toFixed(7);

/** Browser equivalents of the owned Unreal nature materials. No collision edits. */
export class NatureLayer {
  readonly wrapper=new Group();
  readonly banners:Object3D[]=[];
  readonly time={value:0};
  readonly statistics={leafMeshes:0,leafTriangles:0,floors:0,banners:0};
  private textures:Texture[]=[];
  private materials:Material[]=[];
  private constructor() {this.wrapper.name='Unreal nature additions';}
  static async create(architecture:Object3D,content:Object3D,anisotropy:number){
    const layer=new NatureLayer();
    const response=await fetchAsset('/models/nature/manifest.json');
    if(!response.ok)throw new Error(`Nature manifest returned ${response.status}`);
    const manifest=await response.json() as Manifest;
    const textures:Record<string,Texture>={};
    await Promise.all(Object.entries(manifest.textures).map(async([key,url])=>{
      const t=await loadAssetTexture(url);t.flipY=false;t.wrapS=t.wrapT=RepeatWrapping;t.anisotropy=anisotropy;t.colorSpace=key.endsWith('_B')?SRGBColorSpace:NoColorSpace;
      textures[key]=t;layer.textures.push(t);
    }));
    for(const floor of manifest.floors){
      const actor=architecture.getObjectByName(floor.name);if(!actor)throw new Error(`Missing nature floor ${floor.name}`);
      actor.traverse(node=>{if(node instanceof Mesh){
        const customize=(original:MeshPhysicalMaterial)=>{const m=original.clone();m.onBeforeCompile=original.onBeforeCompile;m.customProgramCacheKey=original.customProgramCacheKey;layer.floor(m,floor,textures);layer.materials.push(m);return m;};
        node.material=Array.isArray(node.material)?node.material.map(m=>customize(m as MeshPhysicalMaterial)):customize(node.material as MeshPhysicalMaterial);
      }});layer.statistics.floors++;
    }
    content.updateMatrixWorld(true);
    for(const banner of manifest.banners){
      const actor=content.getObjectByName(banner.name);if(!actor)throw new Error(`Missing wind banner ${banner.name}`);
      layer.banners.push(actor);
      actor.traverse(node=>{if(node instanceof Mesh){
        const originals=Array.isArray(node.material)?node.material:[node.material];
        const materials=originals.map(original=>{const m=original.clone() as MeshPhysicalMaterial;m.onBeforeCompile=original.onBeforeCompile;m.customProgramCacheKey=original.customProgramCacheKey;m.roughness=banner.parameters.FabricRoughness??.96;m.specularIntensity=banner.parameters.FabricSpecular??.075;layer.wind(m,banner);layer.materials.push(m);return m;});
        node.material=Array.isArray(node.material)?materials:materials[0];
        for(const key of ['customDepthMaterial','customDistanceMaterial'] as const){const original=node[key];if(original){const m=original.clone();m.onBeforeCompile=original.onBeforeCompile;m.customProgramCacheKey=original.customProgramCacheKey;layer.wind(m,banner);node[key]=m;layer.materials.push(m);}}
        // WPO is shader-only. Expand bounds, retaining the source vertices/UVs.
        node.geometry=node.geometry.clone();node.geometry.computeBoundingBox();const extent=(banner.parameters.WindAmplitudeCm??5)*.02+.1;node.geometry.boundingBox!.expandByScalar(extent);node.geometry.computeBoundingSphere();node.geometry.boundingSphere!.radius+=extent;
      }});layer.statistics.banners++;
    }
    const leaf=new MeshPhysicalMaterial({name:'Dead leaves ??source Fab maps',map:textures.leaves_B,normalMap:textures.leaves_N,roughnessMap:textures.leaves_ORT,roughness:1,metalness:0,side:DoubleSide,alphaTest:.45,specularIntensity:.25});
    leaf.normalScale.set(1,-1);layer.materials.push(leaf);
    const loader=createAssetGLTFLoader();
    for(const row of manifest.leaves){
      const gltf=await loader.loadAsync(row.url);gltf.scene.updateMatrixWorld(true);
      const parts:InstancedMesh[]=[];gltf.scene.traverse(n=>{if(n instanceof InstancedMesh)parts.push(n);});
      if(!parts.length)throw new Error(`Missing leaf instances ${row.url}`);
      const batch=new BatchedMesh(parts.reduce((s,n)=>s+n.count,0),parts.reduce((s,n)=>s+n.geometry.attributes.position.count,0),parts.reduce((s,n)=>s+n.geometry.index!.count,0),leaf);
      batch.name='Dead leaves - '+row.floor;batch.castShadow=true;batch.receiveShadow=true;batch.sortObjects=false;
      const matrix=new Matrix4();
      for(const part of parts){const geometry=batch.addGeometry(part.geometry);for(let i=0;i<part.count;i++){part.getMatrixAt(i,matrix);matrix.premultiply(part.matrixWorld);batch.setMatrixAt(batch.addInstance(geometry),matrix);}part.geometry.dispose();(Array.isArray(part.material)?part.material:[part.material]).forEach(m=>m.dispose());part.dispose();}
      batch.computeBoundingBox();batch.computeBoundingSphere();layer.wrapper.add(batch);layer.statistics.leafMeshes++;layer.statistics.leafTriangles+=row.triangles;
    }
    layer.wrapper.userData.natureStatistics=layer.statistics;
    return layer;
  }
  private floor(m:MeshPhysicalMaterial,s:Surface,t:Record<string,Texture>){
    const p=(name:string,fallback:number)=>literal(s.parameters[name]??fallback),previous=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
    m.name+=' ??grass, dust and puddles';m.userData={...m.userData,natureFloor:s.name,streamTextures:['grass_B','grass_N','grass_ORM','grass_H','water_B','water_N','water_ORM'].map(name=>t[name])};
    m.onBeforeCompile=(shader,renderer)=>{
      previous(shader,renderer);
      for(const name of ['grass_B','grass_N','grass_ORM','grass_H','water_B','water_N','water_ORM'])shader.uniforms['nature_'+name]={value:t[name]};
      shader.vertexShader='varying vec3 natureWorld;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',worldVertex+'\n#include <project_vertex>');
      shader.fragmentShader=`varying vec3 natureWorld;uniform sampler2D nature_grass_B,nature_grass_N,nature_grass_ORM,nature_grass_H,nature_water_B,nature_water_N,nature_water_ORM;\n${noise}\n`+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
vec2 ground=natureWorld.xz*100.;
vec2 naturePatch=ground/max(${p('DustPatchScale',310)},60.);
vec3 nv=vec3(natureFbm(naturePatch),natureFbm(naturePatch*3.17+vec2(31.7,91.3)),natureFbm(naturePatch*17.3+vec2(63.4,182.6)));
float up=smoothstep(.82,.98,inverseTransformDirection(normalize(vNormal),viewMatrix).y);
float dust=smoothstep(1.-clamp(${p('DustCoverage',.48)},0.,1.)-.14,1.-clamp(${p('DustCoverage',.48)},0.,1.)+.16,nv.x*.75+nv.y*.25)*clamp(${p('DustAmount',.72)},0.,1.)*up;
vec2 organicUV=ground/max(${p('DustTextureScale',200)},1.);
vec3 organic=texture2D(nature_grass_B,organicUV).rgb*vec3(${s.tint.map(literal).join(',')});
vec3 organicORM=texture2D(nature_grass_ORM,organicUV).rgb;
vec2 waterUV=ground/max(${p('WaterTextureScale',200)},1.);
vec2 cells=ground/max(${p('PuddleSpacing',280)},80.),cell=floor(cells);float wet=0.,shore=0.;
for(int y=-1;y<=1;y++){for(int x=-1;x<=1;x++){
vec2 id=cell+vec2(float(x),float(y))+${p('PuddleSeed',17)}*vec2(7.13,3.71);
vec4 h=fract(sin(vec4(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(419.2,371.9)),dot(id,vec2(17.13,91.7))))*43758.5453);
vec2 q=cells-(cell+vec2(float(x),float(y))+.16+.68*h.xy);
float a=h.w*6.2831853,cs=cos(a),sn=sin(a);q=mat2(cs,sn,-sn,cs)*q;
float radius=(.16+.17*h.z)*max(${p('PuddleSize',1)},.01);q/=vec2(radius,radius*(.58+.5*h.x));
float angle=atan(q.y,q.x),edge=1.+.22*sin(3.*angle+a)+.12*sin(5.*angle-a)+.055*sin(9.*angle+a);
float d=length(q)/edge+(nv.z-.5)*${p('ShoreBreakup',.32)};
float enabled=step(h.w,clamp(${p('PuddleCoverage',.88)},0.,1.));
wet=max(wet,(1.-smoothstep(1.-${p('EdgeSoftness',.12)},1.+${p('EdgeSoftness',.12)},d))*enabled);
shore=max(shore,(1.-smoothstep(.92,1.55,d))*enabled);
}}
wet*=up*clamp(${p('PuddleStrength',1)},0.,1.);
float damp=clamp(shore*${p('DampAmount',.65)}+(1.-nv.y)*${p('DampAmount',.65)}*.35,0.,1.)*up;
diffuseColor.rgb=mix(diffuseColor.rgb,organic,dust*.85)*mix(1.,.55,damp);
vec3 waterColor=mix(diffuseColor.rgb*.48,texture2D(nature_water_B,waterUV).rgb*.45,${p('WaterTintStrength',.2)});
diffuseColor.rgb=mix(diffuseColor.rgb,waterColor,wet);
`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,clamp(.77+organicORM.g*.18,.78,.95),dust);
roughnessFactor=mix(roughnessFactor,.28,damp*.85);
roughnessFactor=mix(roughnessFactor,clamp(.025+texture2D(nature_water_ORM,waterUV).g*.08,.035,.12),wet);`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=1.-max(wet,dust);');
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
vec3 scanned=texture2D(nature_grass_N,organicUV).xyz*2.-1.;
float h0=texture2D(nature_grass_H,organicUV).r,hs=1./1024.;
vec2 slope=vec2(texture2D(nature_grass_H,organicUV+vec2(hs,0.)).r-h0,texture2D(nature_grass_H,organicUV+vec2(0.,hs)).r-h0)*${p('DustHeightDepth',.9)}/(hs*max(${p('DustTextureScale',200)},1.));
vec2 ns=scanned.xy/max(scanned.z,.2)*${p('DustNormalStrength',2.6)}-clamp(slope,-1.5,1.5);
vec3 grassNormal=normalize(mat3(viewMatrix)*vec3(ns.x,1.,ns.y));
normal=normalize(mix(normal,grassNormal,dust));
vec2 ripple=(texture2D(nature_water_N,waterUV).xy*2.-1.)*${p('RippleStrength',.1)};
normal=normalize(mix(normal,normalize(mat3(viewMatrix)*vec3(ripple.x,1.,ripple.y)),wet));`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=mix(1.,mix(1.,organicORM.r*mix(.72,1.,h0),${p('DustCavityStrength',.5)}),dust*(1.-wet*.85));`);
    };m.customProgramCacheKey=()=>key+'-nature-floor-v1-'+s.name;m.needsUpdate=true;
  }
  private wind(m:Material,b:Banner){
    const p=(n:string,v:number)=>literal(b.parameters[n]??v),before=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
    const direction=new Vector3(b.direction[0],0,b.direction[1]).normalize();
    const deform=(shader:Parameters<Material['onBeforeCompile']>[0])=>{shader.uniforms.natureTime=this.time;shader.vertexShader='uniform float natureTime;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
vec3 windWorld=(modelMatrix*vec4(transformed,1.)).xyz*100.;
float hanging=clamp((${p('BannerTopZ',-20.5)}-windWorld.y)/max(${p('BannerHeightCm',320)},1.),0.,1.);
float wt=natureTime*${p('WindSpeed',.8)},phase=${p('WindPhase',0)};
vec3 windDir=vec3(${direction.toArray().map(literal).join(',')});
float across=dot(windWorld.xz,vec2(windDir.z,-windDir.x));
float gust=.72+.28*sin(wt*.37+phase*1.31);
float sway=(sin(wt*.92+phase)+.28*sin(wt*.43+phase*1.73))*${p('WindAmplitudeCm',5)}*gust;
float ripple=sin(across*.065-wt*1.63+hanging*4.3+phase)*${p('WindRippleCm',.7)};
float drape=sin(across*.16+phase*.2+hanging*.7)*${p('DrapeDepthCm',1.8)}*pow(hanging,.65);
vec3 displacement=windDir*(sway*pow(hanging,1.6)+ripple*pow(hanging,1.2)+drape)*.01;
transformed+=transpose(mat3(modelMatrix))*displacement;
`);};m.userData.natureWindVertex=deform;m.onBeforeCompile=(shader,renderer)=>{before(shader,renderer);deform(shader);};m.customProgramCacheKey=()=>key+'-nature-wind-v1-'+b.name;m.needsUpdate=true;
  }
  update(seconds:number){this.time.value=seconds;}
  dispose(){this.wrapper.traverse(n=>{if(n instanceof BatchedMesh)n.dispose();});this.textures.forEach(t=>t.dispose());this.materials.forEach(m=>m.dispose());}
}
