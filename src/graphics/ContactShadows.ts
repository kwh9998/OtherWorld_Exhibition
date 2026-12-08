import { graphicsQuality } from './GraphicsQuality';
import { FoliageGBuffer } from './FoliageGBuffer';
import { DirectionalLight, Object3D, PerspectiveCamera, Scene, Vector2, WebGLRenderer } from 'three';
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
  private readonly size=new Vector2();
  private readonly figureShadows?:ProjectionFigureShadows;
  private qualityLevel='';
  private width=0;private height=0;private ratio=0;
  constructor(private readonly renderer:WebGLRenderer,scene:Scene,camera:PerspectiveCamera,projection?:WallProjection){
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
    this.composer.addPass(new OutputPass());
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
  render():void{
    this.renderer.getSize(this.size);
    const preset=graphicsQuality.settings;
    if(this.qualityLevel!==graphicsQuality.level){this.qualityLevel=graphicsQuality.level;this.ao.updateGtaoMaterial({samples:preset.ao});this.ao.updatePdMaterial({samples:preset.denoise});}
    const ratio=Math.min(1.5,this.renderer.getPixelRatio())*preset.scale;
    if(this.width!==this.size.x||this.height!==this.size.y||this.ratio!==ratio){
      this.width=this.size.x;this.height=this.size.y;this.ratio=ratio;
      this.composer.setPixelRatio(ratio);this.composer.setSize(this.width,this.height);
      this.antialias.uniforms.resolution.value.set(1/(this.width*ratio),1/(this.height*ratio));
    }
    this.foliageDepth.render(this.renderer,Math.round(this.width*ratio),Math.round(this.height*ratio));
    this.composer.render();
  }
  dispose():void{this.figureShadows?.dispose();this.foliageDepth.dispose();this.composer.passes.forEach(p=>p.dispose());this.composer.dispose();}
}
