import { graphicsQuality } from './GraphicsQuality';
import { FoliageGBuffer } from './FoliageGBuffer';
import { ACESFilmicToneMapping, BackSide, DirectionalLight, DoubleSide, FrontSide, Mesh, MeshDepthMaterial, MeshStandardMaterial, NoBlending, Object3D, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, SRGBColorSpace, Vector2, WebGLRenderer, type Material, type WebGLRenderTarget } from 'three';
import { prepareMeshes, prepareScene, yieldToBrowser } from './prepareGraphics';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { AtriumAtmosphere } from './AtriumAtmosphere';
import { ProjectionAtmosphere } from './ProjectionAtmosphere';
import type { WallProjection } from '../media/WallProjection';
import { ProjectionFigureShadows } from './ProjectionFigureShadows';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

/** Small-radius, denoised contact occlusion; avoids broad dark screen-space halos. */
export class ContactShadows {
  private readonly composer:EffectComposer;
  private readonly foliageDepth:FoliageGBuffer;
  private readonly ao:GTAOPass;
  private readonly antialias:ShaderPass;
  private readonly outline:OutlinePass;
  private readonly output=new OutputPass();
  private readonly shadowWarmups=new Set<MeshDepthMaterial>();
  private readonly size=new Vector2();
  private readonly figureShadows?:ProjectionFigureShadows;
  private qualityLevel='';
  private width=0;private height=0;private ratio=0;
  constructor(private readonly renderer:WebGLRenderer,private readonly scene:Scene,private readonly camera:PerspectiveCamera,projection?:WallProjection){
    this.composer=new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene,camera));
    this.foliageDepth=new FoliageGBuffer(scene,camera);
    this.ao=new GTAOPass(scene,camera,1,1,{depthTexture:this.foliageDepth.target.depthTexture!,normalTexture:this.foliageDepth.target.texture});
    this.ao.updateGtaoMaterial({radius:.28,thickness:.075,distanceFallOff:1,scale:1,samples:24,screenSpaceRadius:false});
    this.ao.updatePdMaterial({radius:6,depthPhi:1,normalPhi:4,lumaPhi:8,samples:16});
    this.ao.blendIntensity=.68;
    this.composer.addPass(this.ao);
    if(projection){
      this.figureShadows=new ProjectionFigureShadows(renderer,scene,projection.projector);
      this.composer.addPass(new ProjectionAtmosphere(camera,projection,this.ao.depthTexture,this.foliageDepth.target.texture,this.figureShadows));
    }
    if(new URLSearchParams(location.search).get('atmosphere')!=='off'){
      const sun=scene.getObjectByName('DirectionalLight');
      if(!(sun instanceof DirectionalLight))throw new Error('Source sun is missing for the atmosphere.');
      this.composer.addPass(new AtriumAtmosphere(camera,sun,this.ao.depthTexture));
    }
    this.outline=new OutlinePass(new Vector2(1,1),scene,camera);
    // Mounted wood can intersect its backing wall by a few millimetres. Both
    // edge classes stay yellow; ray picking still rejects fully occluded rings.
    this.outline.visibleEdgeColor.set('#ffd52a');this.outline.hiddenEdgeColor.set('#ffd52a');
    this.outline.edgeStrength=5;this.outline.edgeThickness=2;this.outline.edgeGlow=0;this.outline.pulsePeriod=0;this.outline.enabled=false;
    this.composer.addPass(this.outline);
    this.composer.addPass(this.output);
    // Canvas antialiasing does not affect the composer's offscreen targets.
    // The postprocess target has one mip. Explicit LOD avoids undefined texture
    // derivatives in FXAA's varying edge-search loop on Windows ANGLE drivers.
    let fxaa=FXAAShader.fragmentShader.replace('return texture( tex2D, uv );','return textureLod( tex2D, uv, 0.0 );');
    const fxaaStart=fxaa.indexOf('vec4 ApplyFXAA('),fxaaEnd=fxaa.indexOf('void main()',fxaaStart);
    if(fxaaStart<0||fxaaEnd<0)throw new Error('Review the installed FXAA shader adapter.');
    // A single initialized return avoids ANGLE's false uninitialized-return warning.
    fxaa=fxaa.slice(0,fxaaStart)+`vec4 ApplyFXAA(sampler2D tex2D,vec2 texSize,vec2 uv){
      vec4 result=Sample(tex2D,uv);
      LuminanceData luminance=SampleLuminanceNeighborhood(tex2D,texSize,uv);
      if(!ShouldSkipPixel(luminance)){
        float pixelBlend=DeterminePixelBlendFactor(luminance);
        EdgeData edge=DetermineEdge(texSize,luminance);
        float edgeBlend=DetermineEdgeBlendFactor(tex2D,texSize,luminance,edge,uv);
        float finalBlend=max(pixelBlend,edgeBlend);
        if(edge.isHorizontal)uv.y+=edge.pixelStep*finalBlend;
        else uv.x+=edge.pixelStep*finalBlend;
        result=Sample(tex2D,uv);
      }
      return result;
    }\n`+fxaa.slice(fxaaEnd);
    this.antialias=new ShaderPass({...FXAAShader,fragmentShader:fxaa});
    this.composer.addPass(this.antialias);
    renderer.info.autoReset=false;
  }
  setHoveredTree(object:Object3D|undefined):void {this.outline.selectedObjects=object?[object]:[];this.outline.enabled=!!object;}
  private configureSize():void{
    this.renderer.getSize(this.size);
    const preset=graphicsQuality.settings;
    if(this.qualityLevel!==graphicsQuality.level){this.qualityLevel=graphicsQuality.level;this.ao.updateGtaoMaterial({samples:preset.ao});this.ao.updatePdMaterial({samples:preset.denoise});}
    const ratio=Math.min(1.5,this.renderer.getPixelRatio())*preset.scale;
    if(this.width!==this.size.x||this.height!==this.size.y||this.ratio!==ratio){
      this.width=this.size.x;this.height=this.size.y;this.ratio=ratio;
      this.composer.setPixelRatio(ratio);this.composer.setSize(this.width,this.height);
      this.antialias.uniforms.resolution.value.set(1/(this.width*ratio),1/(this.height*ratio));
    }
  }
  private async prepareSunShadows():Promise<void>{
    const sun=this.scene.getObjectByName('DirectionalLight');if(!(sun instanceof DirectionalLight))return;
    const cache=new Map<Material,MeshDepthMaterial>(),meshes:Mesh[]=[];
    this.scene.traverseVisible(o=>{if(o instanceof Mesh&&o.castShadow)meshes.push(o);});
    const saved=meshes.map(mesh=>({mesh,material:mesh.material}));
    try{for(const mesh of meshes){
      const variant=(source:Material)=>{
        const m=source as MeshStandardMaterial;
        let depth=(mesh.customDepthMaterial as MeshDepthMaterial|undefined)??cache.get(source);
        if(!depth){depth=new MeshDepthMaterial();cache.set(source,depth);this.shadowWarmups.add(depth);}
        // Match Three's PCF shadow material, including its custom fabric shaders.
        depth.side=m.shadowSide??(m.side===DoubleSide?DoubleSide:m.side===FrontSide?BackSide:FrontSide);
        depth.map=m.map;depth.alphaMap=m.alphaMap;depth.alphaTest=m.alphaToCoverage ? .5 : m.alphaTest;
        depth.clipShadows=m.clipShadows;depth.clippingPlanes=m.clippingPlanes;depth.clipIntersection=m.clipIntersection;
        depth.displacementMap=m.displacementMap;depth.displacementScale=m.displacementScale;depth.displacementBias=m.displacementBias;
        depth.wireframe=m.wireframe;return depth;
      };
      const original=mesh.material;mesh.material=Array.isArray(original)?original.map(variant):variant(original);
    }
    await prepareMeshes(this.renderer,meshes,sun.shadow.camera,this.scene);
    }finally{saved.forEach(s=>{s.mesh.material=s.material;});}
  }
  /** Prepare the actual offscreen, normal/depth and screen-effect variants.
   * Compiling the scene against the canvas alone leaves all of these cold. */
  async prepare():Promise<void>{
    this.configureSize();
    const renderer=this.renderer,target=renderer.getRenderTarget(),geometry=new PlaneGeometry(2,2);
    geometry.deleteAttribute('normal'); // FullScreenQuad's triangle has position + UV only.
    const quad:Mesh=new Mesh(geometry,this.ao.gtaoMaterial),scene=new Scene(),camera=new OrthographicCamera(-1,1,1,-1,0,1);scene.add(quad);
    try{
      for(const buffer of [this.composer.readBuffer,this.composer.writeBuffer,this.ao.gtaoRenderTarget,this.ao.pdRenderTarget]){
        renderer.initRenderTarget(buffer);await yieldToBrowser();
      }
      renderer.setRenderTarget(this.composer.readBuffer);
      await this.prepareSunShadows();
      await prepareScene(renderer,this.scene,this.camera,this.scene);
      await this.foliageDepth.prepare(renderer,Math.round(this.width*this.ratio),Math.round(this.height*this.ratio));
      // Match OutputPass's first-render defines for our renderer, without drawing.
      this.output.material.defines={};
      if(renderer.outputColorSpace===SRGBColorSpace)this.output.material.defines.SRGB_TRANSFER='';
      if(renderer.toneMapping===ACESFilmicToneMapping)this.output.material.defines.ACES_FILMIC_TONE_MAPPING='';
      this.output.material.needsUpdate=true;this.ao.copyMaterial.blending=NoBlending;
      const effects:{material:Material;target:WebGLRenderTarget|null}[]=[this.ao.gtaoMaterial,this.ao.pdMaterial,this.ao.copyMaterial,this.ao.blendMaterial].map(material=>({material,target:this.composer.readBuffer}));
      for(const pass of this.composer.passes)if(pass.enabled&&(pass instanceof ShaderPass||pass instanceof OutputPass)){
        effects.push({material:pass.material,target:pass===this.antialias?null:this.composer.readBuffer});
      }
      for(const effect of effects){
        quad.material=effect.material;renderer.setRenderTarget(effect.target);
        await renderer.compileAsync(quad,camera,scene);await yieldToBrowser();
      }
    }finally{renderer.setRenderTarget(target);geometry.dispose();}
  }
  render():void{
    this.configureSize();
    this.foliageDepth.render(this.renderer,Math.round(this.width*this.ratio),Math.round(this.height*this.ratio));
    this.composer.render();
  }
  dispose():void{this.shadowWarmups.forEach(m=>m.dispose());this.figureShadows?.dispose();this.foliageDepth.dispose();this.composer.passes.forEach(p=>p.dispose());this.composer.dispose();}
}
