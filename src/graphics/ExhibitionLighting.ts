import { fetchAsset } from '../assets/urls';
import { graphicsQuality } from './GraphicsQuality';
import { PersistentSpotShadows } from './PersistentSpotShadows';
import { Box3, Color, DirectionalLight, FrontSide, Group, HemisphereLight, Light, Material, Mesh, Object3D, PerspectiveCamera, Scene, SpotLight, Vector3, WebGLRenderer } from 'three';
import { RoomIrradiance } from './RoomIrradiance';

interface SourceLight {
  name: string; sourceActor: string; kind: 'sun'|'sky'|'spot'|'area-proxy'; position: number[]; direction: number[];
  colorSrgb: [number,number,number]; intensity: number; units: string|null; range: number;
  innerAngle: number; outerAngle: number; sourceSize: number[]; castsShadow: boolean;
}
interface LightingManifest { version: number; exposure: number; skyFill: number; groundFill: number; localShadowBudget: number; sunShadowSize: number; localShadowSize: number; lights: SourceLight[]; excluded: {name:string;reason:string}[]; limitations: string[] }

/** Every local light and its cached shadow stay enabled independently of the viewer. */
export class ExhibitionLighting {
  readonly root = new Group();
  private readonly locals: SpotLight[] = [];
  private readonly sun: DirectionalLight;
  private readonly bounds = new Box3();
  private readonly shadowCentre = new Vector3(-4,0,-2);
  private readonly atlas: PersistentSpotShadows;
  private readonly irradiance: RoomIrradiance;
  private readonly ceilingOriginals=new Map<Mesh,Material|Material[]>();
  private readonly ceilingMaterials=new Set<Material>();

  private constructor(private readonly manifest: LightingManifest, scene: Scene, renderer: WebGLRenderer, architecture: Object3D, _samplerReserve:number) {
    this.root.name = 'Exhibition lighting - browser translation';
    this.bounds.setFromObject(architecture);
    renderer.toneMappingExposure = manifest.exposure * .87;
    scene.background = new Color('#bccbd3');
    // Replace all three foundation lights, including the unshadowed directional fill.
    const old: Light[]=[]; scene.traverse(o=>{if(o instanceof Light)old.push(o)});
    old.forEach(o=>{o.removeFromParent();if(o instanceof DirectionalLight)o.shadow.dispose()});
    // Closed ceiling slabs must cast from their outer faces. Three's default
    // reversed shadow side samples the underside at the wall's exact height;
    // PCF then leaks sunlight along that coplanar junction. Keep the original
    // visible material and geometry, and isolate this setting from shared floors.
    const ceilingCopies=new Map<Material,Material>();
    for(const name of ['Main gallery ceiling','Left blue room ceiling','Right blue room raised ceiling']){
      architecture.getObjectByName(name)?.traverse(o=>{if(!(o instanceof Mesh))return;
        this.ceilingOriginals.set(o,o.material);
        const copy=(source:Material)=>{
          let material=ceilingCopies.get(source);if(material)return material;
          material=source.clone();material.onBeforeCompile=source.onBeforeCompile;
          material.customProgramCacheKey=source.customProgramCacheKey.bind(source);
          material.shadowSide=FrontSide;
          if(name==='Main gallery ceiling'){
            // Low-order room probes cannot resolve the ceiling's local occlusion.
            // Restrict indirect visibility to the high gallery's downward face;
            // retain the actual material and direct illumination.
            const before=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
            material.onBeforeCompile=(shader,renderer)=>{
              before(shader,renderer);
              shader.vertexShader='varying vec3 roomCeilingWorld;\n'+shader.vertexShader;
              shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nroomCeilingWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
              shader.fragmentShader='varying vec3 roomCeilingWorld;\n'+shader.fragmentShader;
              shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
float roomCeilingMask=smoothstep(3.,3.4,roomCeilingWorld.y)*smoothstep(.5,.9,-inverseTransformDirection(normal,viewMatrix).y);
irradiance*=mix(1.,.12,roomCeilingMask);
#endif
`);
            };
            material.customProgramCacheKey=()=>key+'-local-ceiling-indirect-visibility';
          }
          ceilingCopies.set(source,material);this.ceilingMaterials.add(material);return material;
        };
        o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material);
      });
    }
    const sky = new HemisphereLight('#d8e6df','#53634e',manifest.skyFill * .65);
    sky.name = 'SkyLight - indirect approximation'; this.root.add(sky);
    const bounce = new HemisphereLight('#b2c7af','#28352b',manifest.groundFill * .8);
    bounce.name = 'Interior bounce approximation';this.root.add(bounce);
    const sourceSun=manifest.lights.find(l=>l.kind==='sun');
    if(!sourceSun)throw new Error('Source sun light is missing.');
    this.sun=new DirectionalLight(this.color(sourceSun),sourceSun.intensity);
    this.sun.name=sourceSun.name;this.sun.userData={sourceActor:sourceSun.sourceActor};
    this.sun.castShadow=sourceSun.castsShadow;
    this.sun.shadow.mapSize.setScalar(manifest.sunShadowSize);
    this.bounds.getCenter(this.shadowCentre);
    const radius=this.bounds.getSize(new Vector3()).length()*.5+1;
    this.sun.shadow.camera.left=this.sun.shadow.camera.bottom=-radius;
    this.sun.shadow.camera.right=this.sun.shadow.camera.top=radius;
    this.sun.shadow.camera.near=.1;this.sun.shadow.camera.far=90;
    this.sun.shadow.normalBias=.004;this.sun.shadow.bias=-.00002;
    this.sun.shadow.radius=1.2;
    this.sun.shadow.autoUpdate=false;this.sun.shadow.needsUpdate=true;
    this.sun.target.position.copy(this.shadowCentre);
    this.sun.position.copy(this.shadowCentre).addScaledVector(new Vector3().fromArray(sourceSun.direction),-35);
    this.root.add(this.sun,this.sun.target);
    for(const l of manifest.lights.filter(l=>l.kind==='spot'||l.kind==='area-proxy')) {
      const angle=Math.min(89,l.outerAngle)*Math.PI/180;
      let intensity=l.intensity;
      if(l.units?.includes('LUMENS'))intensity/=2*Math.PI*(1-Math.cos(angle));
      const light=new SpotLight(this.color(l),intensity,l.range,angle,0,2);
      // Three penumbra describes inner/outer angle, rather than Unreal's angle pair.
      light.penumbra=l.kind==='area-proxy'?.48:Math.max(.01,Math.min(1,1-l.innerAngle/l.outerAngle));
      light.name=l.name;light.position.fromArray(l.position);
      light.target.position.copy(light.position).add(new Vector3().fromArray(l.direction));
      // The exported cloth-room fixtures sit 14.6 cm inside the upper floor slab.
      // Mount the browser lamps below its underside so persistent shadows do not
      // occlude the whole beam. Move the target equally to retain the source aim.
      if(/^SpotLight(1[4-9]|21)$/.test(l.name)){
        const mountOffset=new Vector3().fromArray(l.direction).multiplyScalar(.28);
        light.position.add(mountOffset);light.target.position.add(mountOffset);
      }
      light.userData={sourceActor:l.sourceActor,sourceKind:l.kind,sourceSize:l.sourceSize,sourceIntensity:intensity,castsShadow:l.castsShadow};
      light.castShadow=false;light.visible=true;
      light.shadow.mapSize.setScalar(manifest.localShadowSize);
      light.shadow.camera.near=.08;light.shadow.camera.far=l.range||25;
      light.shadow.normalBias=.006;light.shadow.bias=-.00008;
      light.shadow.radius=l.kind==='area-proxy'?1.5:1;
      light.shadow.autoUpdate=false;
      this.locals.push(light);this.root.add(light,light.target);
    }
    scene.add(this.root);
    this.atlas=new PersistentSpotShadows(renderer,scene,this.locals);
    this.irradiance=new RoomIrradiance(scene);
  }

  static async load(scene: Scene, renderer: WebGLRenderer, architecture: Object3D, samplerReserve=5) {
    const response=await fetchAsset('/models/local-updates/lighting.json');
    if(!response.ok)throw new Error(`Lighting manifest returned ${response.status}`);
    const manifest=await response.json() as LightingManifest;
    if(manifest.version!==1)throw new Error('Unsupported lighting manifest.');
    // Match the existing Years display lamps without changing any original fixture.
    const reference=manifest.lights.find(l=>l.name==='SpotLight3');
    if(reference)scene.traverse(o=>{
      if(!o.userData.webAdded||!o.userData.mountPoint)return;
      const target=new Vector3().fromArray(o.userData.mountPoint),normal=new Vector3().fromArray(o.userData.mountNormal);
      const position=target.clone().addScaledVector(normal,.72).add(new Vector3(0,.75,0));
      manifest.lights.push({...reference,name:`${o.name} - spotlight`,sourceActor:`${o.userData.sourceActor}:light`,position:position.toArray(),
        direction:target.sub(position).normalize().toArray(),range:3.2,outerAngle:22,innerAngle:13});
    });
    const rig=new ExhibitionLighting(manifest,scene,renderer,architecture,samplerReserve);
    try{
      if(import.meta.env.DEV&&new URLSearchParams(location.search).has('bakeIrradiance'))await rig.irradiance.capture(renderer,scene,camera=>rig.update(camera));
      else await rig.irradiance.load();
    }
    catch(error){rig.dispose();throw error;}
    return rig;
  }

  private color(l:SourceLight):Color { return new Color().setRGB(...l.colorSrgb,'srgb'); }

  refreshShadows(objects:Object3D[]):void {
    this.sun.shadow.needsUpdate=true;
    this.atlas.refresh(objects);
  }

  update(camera:PerspectiveCamera):void {
    const size=graphicsQuality.settings.sun;
    if(this.sun.shadow.mapSize.x!==size){this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapSize.setScalar(size);this.sun.shadow.needsUpdate=true;}
    this.irradiance?.update(camera.position);
    this.atlas.update(camera);
  }

  get statistics(){return{sourceLights:this.manifest.lights.length+this.manifest.excluded.length,translatedLights:this.manifest.lights.length,localLights:this.locals.length,activeLocalLights:this.locals.filter(l=>l.visible).length,shadowedLocalLights:this.atlas.statistics.shadowed,illumination:'always-on',localShadowBudget:1,persistentShadows:this.atlas.statistics,exposure:this.manifest.exposure*.87,active:this.locals.filter(l=>l.visible).map(l=>l.name).join(', '),activeShadows:this.locals.filter(l=>l.userData.castsShadow).map(l=>l.name).join(', '),excluded:this.manifest.excluded,indirect:this.irradiance.statistics,shadowFilter:'sun 9-tap tent PCF; persistent local 4-tap PCF'};}
  dispose():void {this.atlas.dispose();this.irradiance.dispose();this.locals.forEach(l=>l.shadow.dispose());this.sun.shadow.dispose();this.ceilingOriginals.forEach((material,mesh)=>{mesh.material=material;});this.ceilingMaterials.forEach(m=>m.dispose());this.root.removeFromParent();}
}
