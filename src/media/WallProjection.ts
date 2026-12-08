import { assetUrl } from '../assets/urls';
import { loadAssetTexture } from '../assets/textures';
import { Box3, ClampToEdgeWrapping, Mesh, MeshPhysicalMaterial, NoColorSpace, Object3D, SRGBColorSpace, Texture, Vector3, VideoTexture } from 'three';
import type { ContentManifest } from '../scene/loadExhibitionContent';

/** Wall-local orthographic image segments avoid a single spotlight's end distortion. */
export class WallProjection {
 private static readonly galleryVideo='/assets/videos/kling_20261208_VIDEO_The_existi_3406_0.mp4';
 readonly enabled={value:1};
 readonly beams:{center:Vector3;axis:Vector3;width:number;height:number}[]=[];
 readonly projector=new Vector3(9.2,3.15,-5.3);
 private readonly image:Texture;
 private readonly sampler:{value:Texture};
 private readonly isVideo={value:0};
 private readonly originals=new Map<Mesh,MeshPhysicalMaterial>();
 private readonly materials:MeshPhysicalMaterial[]=[];
 private video?:HTMLVideoElement;
 private videoTexture?:VideoTexture;
 private objectUrl?:string;
 private videoName='';
 private paused=false;
 private manuallyPaused=false;
 private request=0;
 private autoRequested=false;
 private constructor(image:Texture,architecture:Object3D,manifest:ContentManifest){
  this.image=image;this.sampler={value:image};image.flipY=false;image.colorSpace=SRGBColorSpace;image.wrapS=image.wrapT=ClampToEdgeWrapping;
  architecture.updateMatrixWorld(true);
  for(let segment=0;segment<manifest.projectionReceivers.length;segment++){
   const name=manifest.projectionReceivers[segment];const actor=architecture.getObjectByName(name);if(!actor)throw new Error(`Projection receiver missing: ${name}`);
   const points:Vector3[]=[];actor.traverse(n=>{if(n instanceof Mesh){const p=n.geometry.attributes.position;for(let i=0;i<p.count;i++)points.push(new Vector3().fromBufferAttribute(p,i).applyMatrix4(n.matrixWorld));}});
   const center=points.reduce((s,p)=>s.add(p),new Vector3()).multiplyScalar(1/points.length);
   let xx=0,xz=0,zz=0;for(const p of points){const x=p.x-center.x,z=p.z-center.z;xx+=x*x;xz+=x*z;zz+=z*z;}
   const angle=.5*Math.atan2(2*xz,xx-zz),axis=new Vector3(Math.cos(angle),0,Math.sin(angle));if(axis.dot(new Vector3(.743,0,.669))<0)axis.negate();
   const along=points.map(p=>p.dot(axis)),lo=Math.min(...along),width=Math.max(...along)-lo,bounds=new Box3().setFromPoints(points),height=bounds.max.y-bounds.min.y;
   this.beams.push({center:bounds.getCenter(new Vector3()),axis:axis.clone(),width,height});
   actor.userData.projectionCalibration={segment,axis:axis.toArray(),horizontalRange:[lo,lo+width],verticalRange:[bounds.min.y,bounds.max.y],method:'wall-local orthographic thirds'};
   actor.traverse(n=>{
    if(!(n instanceof Mesh)||Array.isArray(n.material))return;
    const original=n.material as MeshPhysicalMaterial,m=original.clone();this.originals.set(n,original);this.materials.push(m);n.material=m;m.name='Calibrated image projection - '+name;
    const before=original.onBeforeCompile.bind(original);
    m.onBeforeCompile=(shader,renderer)=>{
     before(shader,renderer);shader.uniforms.wallImage=this.sampler;shader.uniforms.wallProjection=this.enabled;shader.uniforms.wallVideo=this.isVideo;
     shader.vertexShader='varying vec3 wallWorld;\n'+shader.vertexShader;
     shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwallWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
     shader.fragmentShader='varying vec3 wallWorld;uniform sampler2D wallImage;uniform float wallProjection;uniform float wallVideo;\n'+shader.fragmentShader;
     shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float wallU=clamp((dot(wallWorld,vec3(${axis.x},0.,${axis.z}))-(${lo.toFixed(8)}))/${width.toFixed(8)},0.,1.);
      float wallV=clamp(1.-(wallWorld.y-(${bounds.min.y.toFixed(8)}))/${height.toFixed(8)},0.,1.);
      vec2 printUv=vec2((wallU+${segment.toFixed(1)})/3.,wallV);
      // Slight optical softness, rather than a perfectly sharp emissive decal.
      vec2 pixel=1./vec2(textureSize(wallImage,0));
      vec4 projected=texture2D(wallImage,printUv)*.6;
      projected+=(texture2D(wallImage,printUv+vec2(pixel.x,0.))+texture2D(wallImage,printUv-vec2(pixel.x,0.))+texture2D(wallImage,printUv+vec2(0.,pixel.y))+texture2D(wallImage,printUv-vec2(0.,pixel.y)))*.1;
      if(wallVideo>.5)projected=sRGBTransferEOTF(projected);
      float edge=smoothstep(0.,.025,wallV)*smoothstep(0.,.025,1.-wallV)*smoothstep(0.,.008,printUv.x)*smoothstep(0.,.008,1.-printUv.x);
      float lens=1.-.16*pow(abs(printUv.x-.5)*2.,2.);
      // Reflected projection retains the original wall's pigment and texture.
      vec3 reflectance=mix(vec3(.45),clamp(diffuseColor.rgb,0.,1.),.55);
      totalEmissiveRadiance+=max(projected.rgb-vec3(.004),vec3(0.))*reflectance*wallProjection*1.5*edge*lens;
     `);
    };m.customProgramCacheKey=()=>`wall-projection-${segment}-v2`;m.needsUpdate=true;
   });
  }
 }
 static async create(architecture:Object3D,manifest:ContentManifest){
  const projection=new WallProjection(await loadAssetTexture('/assets/textures/artworks/HaruJi.png'),architecture,manifest);

  return projection;
 }
 updateVisibility(eye:Vector3):void {
  // Warm the video before entering the projection area. Once started, preserve
  // its continuous exhibition timeline even while the visitor walks elsewhere.
  if(this.autoRequested||this.hasVideo||eye.distanceToSquared(this.projector)>144)return;
  this.autoRequested=true;void this.restoreGalleryVideo().catch(error=>console.error('Projection video failed; keeping the image fallback.',error));
 }
 toggle(){this.enabled.value=1-this.enabled.value;return this.enabled.value===1;}
 get imageSampler(){return this.sampler;}
 get videoUniform(){return this.isVideo;}
 get hasVideo(){return !!this.videoTexture;}
 get mediaStatus(){return this.hasVideo?`Video: ${this.videoName} (${this.video?.paused?'paused':'playing'})`:'Showing HaruJi (video fallback).';}
 toggleVideoPlayback(){if(!this.hasVideo)return;this.manuallyPaused=!this.manuallyPaused;this.setPaused(this.paused);}
 async loadVideo(file:File){
  return this.openVideo(URL.createObjectURL(file),file.name,true);
 }
 async restoreGalleryVideo(){
  this.autoRequested=true;
  if(this.video?.getAttribute('src')===assetUrl(WallProjection.galleryVideo)&&this.hasVideo){
   this.manuallyPaused=false;this.video.currentTime=0;this.enabled.value=1;this.setPaused(this.paused);return true;
  }
  return this.openVideo(WallProjection.galleryVideo,'We are Entanglement');
 }
 private async openVideo(url:string,name:string,objectUrl=false){
  this.resetImage();const request=this.request;this.videoName=name;this.manuallyPaused=false;const video=document.createElement('video');video.muted=true;video.loop=true;video.playsInline=true;video.preload='auto';this.video=video;
  if(objectUrl)this.objectUrl=url;video.src=assetUrl(url);
  try{await video.play();if(this.video!==video||this.request!==request)return false;this.videoTexture=new VideoTexture(video);this.videoTexture.colorSpace=NoColorSpace;this.videoTexture.flipY=false;this.sampler.value=this.videoTexture;this.isVideo.value=1;this.enabled.value=1;this.setPaused(this.paused);return true;}
  catch(error){if(this.request!==request)return false;this.resetImage();throw error;}
 }
 resetImage(){this.request++;this.videoName='';this.manuallyPaused=false;this.video?.pause();if(this.video){this.video.removeAttribute('src');this.video.load();}this.video=undefined;this.videoTexture?.dispose();this.videoTexture=undefined;if(this.objectUrl)URL.revokeObjectURL(this.objectUrl);this.objectUrl=undefined;this.sampler.value=this.image;this.isVideo.value=0;}
 setPaused(paused:boolean){this.paused=paused;if(!this.video)return; if(paused||this.manuallyPaused)this.video.pause();else void this.video.play().catch(()=>{});}
 dispose(){this.resetImage();this.originals.forEach((m,n)=>{n.material=m;});this.materials.forEach(m=>m.dispose());this.image.dispose();}
}
