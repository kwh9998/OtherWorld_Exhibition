import { fetchAsset } from '../assets/urls';
import { loadAssetTexture } from '../assets/textures';
import { Color, DoubleSide, FrontSide, MeshPhysicalMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture, Vector3 } from 'three';

interface MaterialDefinition {
  source: string | null;
  name: string;
  kind: 'pbr' | 'grid' | 'woven';
  baseColor: [number,number,number];
  roughness: number;
  metalness: number;
  specular: number;
  twoSided: boolean;
  uv: { repeat: [number,number]; offset: [number,number]; rotation: number; center?: [number,number] };
  map?: string;
  normalMap?: string;
  ormMap?: string;
  normalScale?: [number,number];
  aoEnabled?: boolean;
  aoStrength?: number;
  emissive?: [number,number,number];
  sheen?: number;
  sheenColor?: [number,number,number];
  adjustments?: { saturation?: number; brightness?: number; contrast?: number; tint?: [number,number,number]; minRoughness?: number; maxRoughness?: number; mixColor?: [number,number,number]; mixAmount?: number };
  limitations: string[];
}
interface MaterialManifest {
  version: number;
  materials: Record<string,MaterialDefinition>;
  textures: { url: string; colorSpace: 'srgb' | 'linear'; bytes: number }[];
  statistics: { sourceMaterials: number; textureFiles: number; textureBytes: number };
}

/** A separate, reversible appearance layer. GLB geometry and original material-slot metadata stay intact. */
export class ArchitectureMaterials {
  private readonly images = new Map<string,Promise<Texture>>();
  private readonly textures = new Set<Texture>();
  private readonly materials = new Map<string,Promise<MeshPhysicalMaterial>>();
  private readonly used = new Set<string>();
  assignedSections = 0;

  private constructor(private readonly manifest: MaterialManifest, private readonly anisotropy: number) {}

  static async load(anisotropy: number): Promise<ArchitectureMaterials> {
    const response = await fetchAsset('/models/architecture/materials.json');
    if (!response.ok) throw new Error(`Material manifest returned ${response.status}.`);
    const manifest = await response.json() as MaterialManifest;
    if (manifest.version !== 1 || !manifest.materials.__unassigned__) throw new Error('Invalid architectural material manifest.');
    return new ArchitectureMaterials(manifest, anisotropy);
  }

  async get(source: string | null): Promise<MeshPhysicalMaterial> {
    const key = source ?? '__unassigned__';
    if (!this.manifest.materials[key]) throw new Error(`Missing source material definition: ${source}`);
    this.used.add(key); this.assignedSections++;
    let material = this.materials.get(key);
    if (!material) { material = this.create(this.manifest.materials[key]); this.materials.set(key, material); }
    return material;
  }

  private async texture(url: string, definition: MaterialDefinition, normal = false): Promise<Texture> {
    let image = this.images.get(url);
    if (!image) {
      image = loadAssetTexture(url);
      this.images.set(url, image);
    }
    const original = await image;
    this.textures.add(original);
    const texture = original.clone();
    texture.name = url.split('/').at(-1)!;
    texture.flipY = false;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = this.anisotropy;
    texture.colorSpace = this.manifest.textures.find(row => row.url === url)?.colorSpace === 'srgb' ? SRGBColorSpace : NoColorSpace;
    texture.repeat.fromArray(definition.uv.repeat);
    texture.offset.fromArray(definition.uv.offset);
    texture.center.fromArray(definition.uv.center ?? [0,0]);
    texture.rotation = definition.uv.rotation;
    if (definition.uv.rotation !== 0) {
      // Unreal's graph tiles/offsets first, then rotates around its centre.
      const [sx,sy] = definition.uv.repeat, [ox,oy] = definition.uv.offset;
      const [cx,cy] = definition.uv.center ?? [0,0];
      const c = Math.cos(definition.uv.rotation), s = Math.sin(definition.uv.rotation);
      texture.matrixAutoUpdate = false;
      texture.matrix.set(c*sx,-s*sy,c*(ox-cx)-s*(oy-cy)+cx,
        s*sx,c*sy,s*(ox-cx)+c*(oy-cy)+cy,0,0,1);
    }
    if (definition.kind === 'grid') texture.repeat.setScalar(normal ? 10 : 0.5);
    texture.needsUpdate = true;
    this.textures.add(texture);
    return texture;
  }

  private async create(d: MaterialDefinition): Promise<MeshPhysicalMaterial> {
    const material = new MeshPhysicalMaterial({
      name: d.name, color: new Color(...d.baseColor), roughness: d.roughness, metalness: d.metalness,
      specularIntensity: Math.max(0, Math.min(1, d.specular * 2)), side: d.twoSided ? DoubleSide : FrontSide,
      emissive: new Color(...(d.emissive ?? [0,0,0])), sheen: d.sheen ?? 0,
      sheenColor: new Color(...(d.sheenColor ?? [0,0,0])), sheenRoughness: 0.9,
    });
    const [map, normal, orm] = await Promise.all([
      d.map ? this.texture(d.map,d) : null,
      d.normalMap ? this.texture(d.normalMap,d,true) : null,
      d.ormMap ? this.texture(d.ormMap,d) : null,
    ]);
    material.map = map; material.normalMap = normal;
    if (d.normalScale) material.normalScale.fromArray(d.normalScale);
    material.roughnessMap = material.metalnessMap = orm;
    if (d.aoEnabled && orm) { material.aoMap = orm; material.aoMapIntensity = d.aoStrength ?? 1; }
    material.userData = { sourceMaterial: d.source, kind: d.kind, limitations: d.limitations, originalUVTransform: d.uv };
    this.customize(material,d);
    return material;
  }

  private customize(material: MeshPhysicalMaterial, d: MaterialDefinition): void {
    const adjustment = d.adjustments;
    if (!adjustment && d.kind === 'pbr') return;
    material.customProgramCacheKey = () => `architecture-v1:${d.source ?? 'default'}`;
    material.onBeforeCompile = shader => {
      if (adjustment) {
        shader.uniforms.webSaturation = { value: adjustment.saturation ?? 1 };
        shader.uniforms.webBrightness = { value: adjustment.brightness ?? 1 };
        shader.uniforms.webContrast = { value: adjustment.contrast ?? 1 };
        shader.uniforms.webTint = { value: new Vector3(...(adjustment.tint ?? [1,1,1])) };
        shader.uniforms.webMix = { value: new Vector3(...(adjustment.mixColor ?? [0,0,0])) };
        shader.uniforms.webMixAmount = { value: adjustment.mixAmount ?? 0 };
        shader.uniforms.webMinRoughness = { value: adjustment.minRoughness ?? 0 };
        shader.uniforms.webMaxRoughness = { value: adjustment.maxRoughness ?? 1 };
        shader.fragmentShader = `uniform float webSaturation,webBrightness,webContrast,webMixAmount,webMinRoughness,webMaxRoughness;
          uniform vec3 webTint,webMix;\n` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          float webLuma = dot(diffuseColor.rgb,vec3(0.3,0.59,0.11));
          diffuseColor.rgb = pow(max(mix(vec3(webLuma),diffuseColor.rgb,webSaturation)*webBrightness*webTint,vec3(0.0)),vec3(webContrast));
          diffuseColor.rgb = mix(diffuseColor.rgb,webMix,webMixAmount);`);
        if (d.ormMap) shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(mix(webMinRoughness,webMaxRoughness,roughnessFactor),0.0,1.0);`);
      }
      if (d.kind === 'grid') {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          vec4 webNearGrid = texture2D(map,vMapUv*10.0);
          vec4 webFarGrid = texture2D(map,vMapUv);
          vec4 webFineGrid = texture2D(map,vMapUv*40.0);
          float webFade = clamp(length(vViewPosition)/15.0,0.0,1.0);
          float webChecker = mix(0.4,1.0,webFineGrid.r);
          float webMask = mix(webNearGrid.r,0.5,webFade);
          float webIntensity = mix(0.295,0.66,mix(webFarGrid.r+webNearGrid.r*(1.0-webFade),0.5,0.5))*0.5;
          diffuseColor.rgb = vec3(mix(webChecker,1.0-webChecker,webMask)*webIntensity);`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(mix(0.0,0.5,webFarGrid.r)+mix(mix(0.7,1.0,webNearGrid.r),1.0,webFade),0.0,1.0);`);
      }
      if (d.kind === 'woven') {
        shader.vertexShader = 'varying vec2 webFabricUv;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nwebFabricUv=uv;');
        shader.fragmentShader = 'varying vec2 webFabricUv;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          vec2 webQ=webFabricUv;
          vec2 webFq=webQ*1050.0;
          vec2 webAa=clamp(1.0-fwidth(webFq)*1.7,0.0,1.0);
          vec2 webWave=sin(webFq*6.2831853)*webAa;
          vec2 webThread=cos(webFq*6.2831853)*webAa;
          float webSlub=sin(webQ.x*137.0+sin(webQ.y*21.0))*sin(webQ.y*181.0+sin(webQ.x*29.0));
          diffuseColor.rgb*=1.0+0.035*(webThread.x+webThread.y)+0.035*webSlub;`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor=clamp(0.94+0.025*webSlub+0.012*webThread.x,0.89,0.99);`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 webP0=dFdx(-vViewPosition),webP1=dFdy(-vViewPosition);
          vec2 webSt0=dFdx(webFabricUv),webSt1=dFdy(webFabricUv);
          vec3 webT=webP0*webSt1.y-webP1*webSt0.y;
          vec3 webB=-webP0*webSt1.x+webP1*webSt0.x;
          float webLen=max(max(dot(webT,webT),dot(webB,webB)),1e-10);
          normal=normalize(normal+inversesqrt(webLen)*0.065*(webT*webWave.x-webB*webWave.y));`);
      }
    };
  }

  get statistics() { return { ...this.manifest.statistics, usedMaterials: this.used.size, assignedSections: this.assignedSections }; }
  disposeTextures(): void { this.textures.forEach(texture => texture.dispose()); this.textures.clear(); }
}
