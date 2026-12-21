import { loadAssetTexture } from '../assets/textures';
import { ClampToEdgeWrapping, DoubleSide, FrontSide, MeshDepthMaterial, MeshDistanceMaterial, MeshPhysicalMaterial, NoColorSpace, RepeatWrapping, RGBADepthPacking, SRGBColorSpace, Texture } from 'three';
import { ArchitectureMaterials } from './ArchitectureMaterials';

export interface ContentMaterialDefinition {
  architectureReference?: boolean; name?:string; kind?:string; baseColor?:[number,number,number]; roughness?:number; metalness?:number; specular?:number;
  twoSided?:boolean; map?:string; normalMap?:string; ormMap?:string; alphaMap?:string; roughnessMap?:string; weaveMap?:string;
  normalY?:number; normalStrength?:number; opacity?:number; printWidth?:number; printHeight?:number; emissiveStrength?:number;
  shadowDensity?:number; flowSpeed?:number; eddyRadius?:number; coverageBias?:number; saturation?:number; brightness?:number;
}

const wave=/*glsl*/`
vec3 pondWave(vec2 q,float t){
 vec2 k0=vec2(.016,.009),k1=vec2(-.025,.036),k2=vec2(.087,.041),k3=vec2(-.13,.18),k4=vec2(.65,.39);
 float p0=dot(q,k0)+t*.63,p1=dot(q,k1)-t*.91,p2=dot(q,k2)+t*1.27,p3=dot(q,k3)-t*1.76;
 float h=.18*sin(p0)+.09*sin(p1)+.025*sin(p2)+.012*sin(p3);
 vec2 slope=.18*k0*cos(p0)+.09*k1*cos(p1)+.025*k2*cos(p2)+.012*k3*cos(p3)+.007*k4*cos(dot(q,k4)+t*2.8);
 return vec3(h,slope);
}`;

/** Source images and a small, explicit browser equivalent of unsupported Unreal shaders. */
export class ContentMaterials {
  readonly time={value:0};
  readonly waterMaterials:MeshPhysicalMaterial[]=[];
  private readonly textures=new Map<string,Promise<Texture>>();
  private readonly loaded=new Set<Texture>();
  private readonly materials=new Map<string,Promise<MeshPhysicalMaterial>>();
  private readonly shadowMaterials=new Map<string,{depth:MeshDepthMaterial;distance:MeshDistanceMaterial}>();
  private constructor(private readonly definitions:Record<string,ContentMaterialDefinition>,private readonly architecture:ArchitectureMaterials,private readonly anisotropy:number){}
  static async create(definitions:Record<string,ContentMaterialDefinition>,anisotropy:number){return new ContentMaterials(definitions,await ArchitectureMaterials.load(anisotropy),anisotropy);}
  private texture(url:string,color=false){
    const key=url+'|'+color;let result=this.textures.get(key);
    if(!result){result=loadAssetTexture(url).then(t=>{t.flipY=false;t.colorSpace=color?SRGBColorSpace:NoColorSpace;t.wrapS=t.wrapT=RepeatWrapping;t.anisotropy=this.anisotropy;this.loaded.add(t);return t;});this.textures.set(key,result);}return result;
  }
  get(path:string|null):Promise<MeshPhysicalMaterial>{
    const key=path??'__unassigned__';let result=this.materials.get(key);
    if(!result){result=this.build(key);this.materials.set(key,result);}return result;
  }
  async preload(paths:(string|null)[]):Promise<void>{
    const unique=[...new Set(paths)];let next=0;
    await Promise.all(Array.from({length:Math.min(4,unique.length)},async()=>{while(next<unique.length)await this.get(unique[next++]);}));
  }
  private async build(path:string){
    const d=this.definitions[path];
    if(d?.architectureReference)return this.architecture.get(path);
    if(!d)throw new Error(`Missing content material ${path}`);
    const m=new MeshPhysicalMaterial({roughness:d.roughness??.75,metalness:d.metalness??0,specularIntensity:d.specular??.4,side:d.twoSided?DoubleSide:FrontSide});
    m.name=d.name??path;m.userData={sourceMaterial:path,kind:d.kind};m.color.fromArray(d.baseColor??[1,1,1]);
    const [map,normal,orm,roughness,alpha]=await Promise.all([
      d.map?this.texture(d.map,true):null,d.normalMap?this.texture(d.normalMap):null,
      d.ormMap?this.texture(d.ormMap):null,d.roughnessMap?this.texture(d.roughnessMap):null,d.alphaMap?this.texture(d.alphaMap):null,
    ]);
    m.map=map;m.normalMap=normal;m.alphaMap=alpha;
    if(normal)m.normalScale.set(d.normalStrength??1,(d.normalStrength??1)*(d.normalY??-1));
    if(orm){m.roughnessMap=orm;m.metalnessMap=orm;}
    if(roughness)m.roughnessMap=roughness;
    if(d.kind==='foliage'){m.side=DoubleSide;m.alphaTest=.45;m.shadowSide=DoubleSide;m.sheen=.16;m.sheenColor.setRGB(.15,.25,.08);}
    if(d.emissiveStrength&&m.map){m.emissiveMap=m.map;m.emissive.setRGB(1,1,1);m.emissiveIntensity=d.emissiveStrength;}
    if(d.kind==='sheer'){
      m.transparent=true;m.opacity=d.opacity??.4;m.depthWrite=false;m.side=DoubleSide;m.forceSinglePass=true;m.sheen=.45;m.sheenColor.setRGB(.2,.23,.16);
      if(m.map){m.map=m.map.clone();this.loaded.add(m.map);m.map.wrapS=m.map.wrapT=ClampToEdgeWrapping;m.map.repeat.set(1/(d.printWidth??1),1/(d.printHeight??1));m.map.offset.set((1-m.map.repeat.x)/2,(1-m.map.repeat.y)/2);m.emissiveMap=m.map;}
      // Stable broad fabric shadows; avoids per-pixel stochastic noise on the floor.
      const depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking,side:DoubleSide}),distance=new MeshDistanceMaterial({side:DoubleSide});
      for(const shadow of [depth,distance]){
        shadow.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>\nvec2 cell=floor(gl_FragCoord.xy/3.);float h=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);if(h>${Math.min(.8,(d.opacity??.4)*(d.shadowDensity??.6)).toFixed(4)})discard;`);
        };shadow.customProgramCacheKey=()=>`sheer-shadow-${d.opacity}`;
      }
      this.shadowMaterials.set(path,{depth,distance});
    }
    if(d.kind==='water'||d.kind==='algae'){
      const algae=d.kind==='algae';if(algae){m.alphaTest=.35;m.side=DoubleSide;}else{m.side=DoubleSide;m.envMapIntensity=1.3;this.waterMaterials.push(m);}
      m.onBeforeCompile=shader=>{
        shader.uniforms.exhibitTime=this.time;
        shader.vertexShader='uniform float exhibitTime;varying vec3 exhibitWorld;\n'+wave+'\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nvec4 wp=modelMatrix*vec4(transformed,1.);transformed.y+=pondWave(wp.xz*100.,exhibitTime).x*.01;exhibitWorld=wp.xyz;`);
        shader.fragmentShader='uniform float exhibitTime;varying vec3 exhibitWorld;\n'+wave+'\n'+shader.fragmentShader;
        if(algae)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',/*glsl*/`
          vec2 flow=vec2(.8+.35*sin(vMapUv.y*13.),.4*cos(vMapUv.x*11.));
          float phase0=fract(exhibitTime/60.),phase1=fract(exhibitTime/60.+.5),weight=abs(phase0*2.-1.);
          vec2 eddy=vec2(sin(exhibitTime*.29+vMapUv.y*19.+vMapUv.x*4.),cos(exhibitTime*.23+vMapUv.x*16.-vMapUv.y*5.))*${(d.eddyRadius??3.5).toFixed(4)}/vec2(2169.32,1496.51);
          vec2 travel=flow*(60.*${(d.flowSpeed??.18).toFixed(4)})/vec2(2169.32,1496.51);
          vec4 a=texture2D(map,vMapUv+eddy-travel*phase0),b=texture2D(map,vMapUv+eddy-travel*phase1),s=mix(a,b,weight);
          float coverage=clamp((s.a-.078)/.56+${(d.coverageBias??-.025).toFixed(4)},0.,1.);
          vec2 micro=(vMapUv+eddy)*vec2(2169.32,1496.51)*1.7;
          float rnd=fract(sin(dot(floor(micro),vec2(12.9898,78.233)))*43758.5453);
          float holes=step(.965,rnd)*(1.-smoothstep(.16,.42,length(fract(micro)-.5)));
          diffuseColor.rgb*=mix(s.rgb,vec3(.065,.12,.018),.16)*(.91+.13*rnd);
          diffuseColor.a*=coverage*(1.-holes*.88);
        `);
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>\nvec3 pw=pondWave(exhibitWorld.xz*100.,exhibitTime);normal=normalize(mat3(viewMatrix)*vec3(-pw.y,1.,-pw.z));`);
      };
      m.customProgramCacheKey=()=>`pond-${d.kind}-v1`;
    }else if(d.kind==='sheer'){
      m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\nvec2 weave=vMapUv*vec2(1306.3,3180.8);vec2 aa=clamp(1.-fwidth(weave)*1.8,0.,1.);roughnessFactor=clamp(roughnessFactor+.025*sin(weave.x*6.283)*aa.x,.7,1.);`);};m.customProgramCacheKey=()=>`printed-sheer-v1`;
    }else if((d.saturation??1)!==1||(d.brightness??1)!==1){
      m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>\nfloat l=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));diffuseColor.rgb=mix(vec3(l),diffuseColor.rgb,${(d.saturation??1).toFixed(4)})*${(d.brightness??1).toFixed(4)};`);};m.customProgramCacheKey=()=>`content-adjust-${d.saturation}-${d.brightness}`;
    }
    return m;
  }
  shadows(path:string){return this.shadowMaterials.get(path);}
  dispose(){this.loaded.forEach(t=>t.dispose());this.architecture.disposeTextures();this.shadowMaterials.forEach(s=>{s.depth.dispose();s.distance.dispose();});}
}
