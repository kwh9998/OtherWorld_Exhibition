import { assetUrl } from '../assets/urls';
import { Box3, Material, Mesh, MeshBasicMaterial, Object3D, SRGBColorSpace, Vector2, Vector3, VideoTexture } from 'three';

/** A held plant plays the gallery video; release leaves its paused frame visible. */
export class PlantScreenVideo {
  readonly video=document.createElement('video');
  private readonly texture:VideoTexture;
  private readonly originals=new Map<Mesh,Material|Material[]>();
  private readonly materials:MeshBasicMaterial[]=[];
  private requested=false;
  private request=0;
  private readonly aspect={value:16/9};
  private readonly active={value:0};

  constructor(content:Object3D,private readonly publish:(state:string)=>void){
    const display=content.getObjectByName('Display');
    if(!display)throw new Error('Interactive Plant Growing display is missing.');

    this.video.preload='none';this.video.muted=true;this.video.loop=false;this.video.playsInline=true;
    this.texture=new VideoTexture(this.video);this.texture.colorSpace=SRGBColorSpace;this.texture.flipY=false;
    const size=new Box3().setFromObject(display).getSize(new Vector3()),screenAspect=Math.hypot(size.x,size.z)/size.y;
    display.traverse(o=>{if(!(o instanceof Mesh))return;
      const uv=o.geometry.attributes.uv;
      const us=Array.from({length:uv.count},(_,i)=>uv.getX(i)),vs=Array.from({length:uv.count},(_,i)=>uv.getY(i));
      const min=new Vector2(Math.min(...us),Math.min(...vs)),range=new Vector2(Math.max(...us)-min.x,Math.max(...vs)-min.y);
      const material=new MeshBasicMaterial({map:this.texture,color:0xffffff,side:(Array.isArray(o.material)?o.material[0]:o.material).side,toneMapped:false});
      material.name='Interactive Plant Growing — hold-to-play display';
      material.onBeforeCompile=shader=>{
        shader.uniforms.plantVideoActive=this.active;shader.uniforms.plantVideoAspect=this.aspect;
        shader.uniforms.plantScreenAspect={value:screenAspect};shader.uniforms.plantUvMin={value:min};shader.uniforms.plantUvRange={value:range};
        shader.fragmentShader='uniform float plantVideoActive,plantVideoAspect,plantScreenAspect;uniform vec2 plantUvMin,plantUvRange;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          vec2 screenUv=(vMapUv-plantUvMin)/plantUvRange;
          vec2 fit=vec2(max(1.,plantScreenAspect/plantVideoAspect),max(1.,plantVideoAspect/plantScreenAspect));
          vec2 videoUv=(screenUv-.5)*fit+.5;
          vec4 videoColor=texture2D(map,videoUv);
          #ifdef DECODE_VIDEO_TEXTURE
            videoColor=sRGBTransferEOTF(videoColor);
          #endif
          float inFrame=step(0.,videoUv.x)*step(videoUv.x,1.)*step(0.,videoUv.y)*step(videoUv.y,1.);
          diffuseColor*=vec4(videoColor.rgb*inFrame*plantVideoActive,1.);
        `);
      };
      material.customProgramCacheKey=()=>`plant-screen-video-v1-${o.uuid}`;
      this.originals.set(o,o.material);this.materials.push(material);o.material=material;
    });
    this.video.addEventListener('loadedmetadata',this.onMetadata);
    this.video.addEventListener('error',this.onError);
    this.video.addEventListener('ended',this.onEnded);
    this.publish('idle');
  }
  private readonly onMetadata=()=>{if(this.video.videoHeight)this.aspect.value=this.video.videoWidth/this.video.videoHeight;};
  private readonly onError=()=>{this.stop();this.publish('error');};
  private readonly onEnded=()=>{
    this.stop();this.active.value=0;this.video.currentTime=0;
  };
  start():void {
    if(!this.video.getAttribute('src'))this.video.src=assetUrl('/assets/videos/kling_20261207_VIDEO_Plants_gro_397_0.mp4');
    this.requested=true;const request=++this.request;this.publish('loading');
    void this.video.play().then(()=>{
      if(!this.requested||request!==this.request){if(!this.requested)this.video.pause();return;}
      this.active.value=1;this.publish('playing');
    }).catch(()=>{if(request===this.request){this.stop();this.publish('error');}});
  }
  stop():void {
    this.requested=false;this.request++;this.video.pause();
    // Keep the last frame visible and preserve the position for the next hold.
    this.publish('idle');
  }
  dispose():void {
    this.stop();this.video.removeEventListener('loadedmetadata',this.onMetadata);this.video.removeEventListener('error',this.onError);this.video.removeEventListener('ended',this.onEnded);
    this.video.removeAttribute('src');this.video.load();this.texture.dispose();this.materials.forEach(m=>m.dispose());
    this.originals.forEach((m,o)=>{o.material=m;});
  }
}
