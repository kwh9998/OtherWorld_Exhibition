import { Color, DepthTexture, HalfFloatType, Material, Mesh, MeshNormalMaterial, MeshStandardMaterial, NearestFilter, PerspectiveCamera, Scene, UnsignedIntType, WebGLRenderer, WebGLRenderTarget } from 'three';
import { prepareScene } from './prepareGraphics';

/** Leaf-shaped normals/depth for contact AO and fog, rather than solid foliage cards. */
export class FoliageGBuffer {
  readonly target = new WebGLRenderTarget(1,1,{type:HalfFloatType,minFilter:NearestFilter,magFilter:NearestFilter,depthTexture:new DepthTexture(1,1,UnsignedIntType)});
  private readonly variants = new Map<Material,MeshNormalMaterial>();
  private readonly opaqueVariants = new Map<string,MeshNormalMaterial>();
  constructor(private readonly scene:Scene,private readonly camera:PerspectiveCamera){}
  async prepare(renderer:WebGLRenderer,width:number,height:number):Promise<void>{
    this.target.setSize(width,height);
    const saved:{mesh:Mesh;material:Material|Material[]}[]=[],target=renderer.getRenderTarget(),shadow=renderer.shadowMap.enabled;
    try{
      this.scene.traverse(o=>{if(o instanceof Mesh){saved.push({mesh:o,material:o.material});o.material=Array.isArray(o.material)?o.material.map(m=>this.normal(m)):this.normal(o.material);}});
      renderer.shadowMap.enabled=false;renderer.setRenderTarget(this.target);renderer.initRenderTarget(this.target);
      await prepareScene(renderer,this.scene,this.camera,this.scene);
    }finally{saved.forEach(s=>{s.mesh.material=s.material;});renderer.shadowMap.enabled=shadow;renderer.setRenderTarget(target);}
  }
  private normal(source:Material):MeshNormalMaterial {
    const leaf=source as MeshStandardMaterial;
    const cutout=leaf.alphaTest>0&&(leaf.map||leaf.alphaMap);
    const key=`${source.side}-${!!leaf.flatShading}`;
    let result=cutout?this.variants.get(source):this.opaqueVariants.get(key);if(result)return result;
    result=new MeshNormalMaterial({side:source.side,flatShading:leaf.flatShading});
    if(leaf.alphaTest>0&&(leaf.map||leaf.alphaMap)){
      const map=leaf.map,alpha=leaf.alphaMap;
      map?.updateMatrix();alpha?.updateMatrix();
      result.onBeforeCompile=shader=>{
        shader.uniforms.leafMap={value:map};shader.uniforms.leafAlpha={value:alpha};
        shader.uniforms.leafTransform={value:(map??alpha)!.matrix};
        shader.vertexShader='varying vec2 leafUv;uniform mat3 leafTransform;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nleafUv=(leafTransform*vec3(uv,1.)).xy;');
        shader.fragmentShader='varying vec2 leafUv;uniform sampler2D leafMap,leafAlpha;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>\nfloat leafOpacity=${leaf.opacity.toFixed(4)};${map?'leafOpacity*=texture2D(leafMap,leafUv).a;':''}${alpha?'leafOpacity*=texture2D(leafAlpha,leafUv).g;':''}if(leafOpacity<${leaf.alphaTest.toFixed(4)})discard;`);
      };
      result.customProgramCacheKey=()=>`leaf-normal-${!!map}-${!!alpha}-${leaf.alphaTest}-${leaf.opacity}`;
    }
    if(cutout)this.variants.set(source,result);else this.opaqueVariants.set(key,result);return result;
  }
  render(renderer:WebGLRenderer,width:number,height:number):void {
    if(this.target.width!==width||this.target.height!==height)this.target.setSize(width,height);
    const saved:{mesh:Mesh;material:Material|Material[];visible:boolean}[]=[];
    const target=renderer.getRenderTarget(),background=this.scene.background;
    const clear=renderer.getClearColor(new Color()),alpha=renderer.getClearAlpha();
    const shadowEnabled=renderer.shadowMap.enabled;
    try{
      this.scene.traverse(o=>{if(o instanceof Mesh){saved.push({mesh:o,material:o.material,visible:o.visible});
        const list=Array.isArray(o.material)?o.material:[o.material];
        // Translucent scrims are not opaque blockers in the depth buffer.
        if(list.every(m=>m.transparent&&!m.depthWrite))o.visible=false;
        o.material=Array.isArray(o.material)?list.map(m=>this.normal(m)):this.normal(list[0]);
      }});
      this.scene.background=null;renderer.shadowMap.enabled=false;
      renderer.setRenderTarget(this.target);renderer.setClearColor(0x7777ff,1);renderer.clear();renderer.render(this.scene,this.camera);
    }finally{
      saved.forEach(s=>{s.mesh.material=s.material;s.mesh.visible=s.visible;});
      this.scene.background=background;renderer.shadowMap.enabled=shadowEnabled;
      renderer.setRenderTarget(target);renderer.setClearColor(clear,alpha);
    }
  }
  dispose():void{this.target.dispose();this.variants.forEach(m=>m.dispose());this.opaqueVariants.forEach(m=>m.dispose());}
}
