import { DataTexture, LinearMipmapLinearFilter, HalfFloatType, WebGLRenderTarget, Vector2, Matrix4, PlaneGeometry, Quaternion, RGBAFormat, Vector3, type ShaderMaterial, type PerspectiveCamera, type Scene, type Texture, type WebGLRenderer } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/** Two small, clipped mirror views; only the Intro materials sample them. */
export class IntroReflections {
  private readonly black=new DataTexture(new Uint8Array([0,0,0,255]),1,1,RGBAFormat);
  private readonly floor=new Reflector(new PlaneGeometry(1,1),{textureWidth:768,textureHeight:384,multisample:0,clipBias:.001});
  private readonly ceiling=new Reflector(new PlaneGeometry(1,1),{textureWidth:768,textureHeight:384,multisample:0,clipBias:.001});
  private readonly atlas=new WebGLRenderTarget(768,768,{type:HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:LinearMipmapLinearFilter});
  readonly uniforms={
    introPlanarReflection:{value:null as Texture|null},
    introFloorReflectionMatrix:{value:new Matrix4()},introCeilingReflectionMatrix:{value:new Matrix4()},
    introPlanarReady:{value:0},
  };
  private readonly eye=new Vector3(Infinity,Infinity,Infinity);
  private readonly rotation=new Quaternion();
  private lastUpdate=-Infinity;
  constructor(){
    this.black.needsUpdate=true;
    this.uniforms.introPlanarReflection.value=this.black;
    this.floor.position.y=-3.595;this.floor.rotation.x=-Math.PI/2;
    this.ceiling.position.y=-.205;this.ceiling.rotation.x=Math.PI/2;
    this.floor.updateMatrixWorld();this.ceiling.updateMatrixWorld();
  }
  update(scene:Scene,renderer:WebGLRenderer,camera:PerspectiveCamera,time:number){
    const p=camera.position;
    if(p.y< -3.6||p.y>-.2||p.x< -8.5||p.x>3.5||p.z<1||p.z>14.5)return;
    const moved=this.eye.distanceToSquared(p)>.000025||this.rotation.angleTo(camera.quaternion)>.002;
    if(time-this.lastUpdate<(moved?100:900))return;
    camera.updateMatrixWorld();
    // Never bind a render target as a sampler while writing that same target.
    this.uniforms.introPlanarReflection.value=this.black;
    this.uniforms.introPlanarReady.value=0;
    try{
      for(const [mirror,matrix] of [[this.floor,this.uniforms.introFloorReflectionMatrix],[this.ceiling,this.uniforms.introCeilingReflectionMatrix]] as const){
        const material=mirror.material as ShaderMaterial;
        mirror.onBeforeRender(renderer,scene,camera,mirror.geometry,material,null!);
        matrix.value.copy(material.uniforms.textureMatrix.value).multiply(new Matrix4().copy(mirror.matrixWorld).invert());
      }
      renderer.initRenderTarget(this.atlas);
      renderer.copyTextureToTexture(this.floor.getRenderTarget().texture,this.atlas.texture,null,new Vector2(0,0));
      renderer.copyTextureToTexture(this.ceiling.getRenderTarget().texture,this.atlas.texture,null,new Vector2(0,384));
      this.eye.copy(p);this.rotation.copy(camera.quaternion);this.lastUpdate=time;
    }finally{
      this.uniforms.introPlanarReflection.value=this.atlas.texture;
      this.uniforms.introPlanarReady.value=1;
    }
  }
  dispose(){for(const mirror of [this.floor,this.ceiling]){mirror.dispose();mirror.geometry.dispose();}this.atlas.dispose();this.black.dispose();}
}
