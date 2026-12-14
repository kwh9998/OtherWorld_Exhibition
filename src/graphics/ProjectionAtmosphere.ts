import { graphicsQuality } from './GraphicsQuality';
import { Box3, DepthTexture, Matrix4, PerspectiveCamera, Texture, Vector3, Vector4 } from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { WallProjection } from '../media/WallProjection';
import type { ProjectionFigureShadows } from './ProjectionFigureShadows';

/** Restrained projector scattering, integrated only up to the visible scene depth. */
export class ProjectionAtmosphere extends ShaderPass {
  constructor(private readonly camera:PerspectiveCamera,projection:WallProjection,depth:DepthTexture,normals:Texture,figures:ProjectionFigureShadows){
    const bounds=new Box3().setFromPoints([projection.projector,...projection.beams.flatMap(b=>[
      b.center.clone().addScaledVector(b.axis,-b.width/2).add(new Vector3(0,-b.height/2,0)),
      b.center.clone().addScaledVector(b.axis,b.width/2).add(new Vector3(0,b.height/2,0)),
    ])]).expandByScalar(.1);
    super({uniforms:{
      marchSteps:{value:32},tDiffuse:{value:null},tDepth:{value:null},tNormal:{value:null},wallImage:{value:null},enabled:{value:0},isVideo:{value:0},
      reflectionStrength:{value:1},floorRoughness:{value:.48},
      figureMask:{value:null},figureBounds:{value:figures.bounds},figureFloor:{value:figures.floorY},
      inverseProjection:{value:new Matrix4()},cameraWorld:{value:new Matrix4()},eye:{value:new Vector3()},
      source:{value:projection.projector},volumeMin:{value:bounds.min},volumeMax:{value:bounds.max},
      targets:{value:projection.beams.map(b=>new Vector4(b.center.x,b.center.y,b.center.z,b.height))},
      axes:{value:projection.beams.map(b=>new Vector4(b.axis.x,0,b.axis.z,b.width))},
    },vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`precision highp float;
      varying vec2 vUv;
      uniform int marchSteps;
      uniform sampler2D tDiffuse,tDepth,tNormal,wallImage,figureMask;
      uniform vec4 figureBounds;
      uniform float figureFloor;
      uniform mat4 inverseProjection,cameraWorld;
      uniform vec3 eye,source,volumeMin,volumeMax;
      uniform vec4 targets[3],axes[3];
      uniform float enabled,isVideo,reflectionStrength,floorRoughness;
      float figureVisibility(vec3 surface,vec3 normal){
        float receiver=(1.-smoothstep(.018,.06,abs(surface.y-figureFloor)))*smoothstep(.9,.99,normal.y);
        if(receiver<=0.||surface.x<volumeMin.x||surface.x>volumeMax.x||surface.z<volumeMin.z||surface.z>volumeMax.z)return 1.;
        vec2 uv=(surface.xz-figureBounds.xy)/figureBounds.zw;uv.y=1.-uv.y;
        if(min(uv.x,uv.y)<0.||max(uv.x,uv.y)>1.)return 1.;
        float shadow=0.;
        // Deterministic tent filtering avoids stippling and keeps a soft edge.
        vec2 spread=vec2(.035)/figureBounds.zw;
        for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
          float weight=float((3-abs(x))*(3-abs(y)))/81.;
          shadow+=textureLod(figureMask,clamp(uv+vec2(float(x),float(y))*spread,0.,1.),0.).r*weight;
        }
        return 1.-shadow*receiver*.58;
      }
      // Mirror the viewing ray across the floor and intersect the calibrated wall
      // rectangles. This remains stable when a wall leaves the camera's view.
      vec3 floorReflection(vec3 surface,vec3 ray,vec3 normal){
        float floorY=targets[0].y-targets[0].w*.5;
        if(abs(surface.y-figureFloor)<abs(surface.y-floorY))floorY=figureFloor;
        float floorMask=(1.-smoothstep(.025,.08,abs(surface.y-floorY)))*smoothstep(.9,.99,normal.y);
        if(floorMask<=0.||surface.x<volumeMin.x||surface.x>volumeMax.x||surface.z<volumeMin.z||surface.z>volumeMax.z)return vec3(0.);
        vec3 reflected=reflect(ray,vec3(0.,1.,0.));
        float nearest=1000.;vec2 imageUv=vec2(0.);float mask=0.;
        for(int j=0;j<3;j++){
          vec3 wallNormal=cross(axes[j].xyz,vec3(0.,1.,0.));
          float denominator=dot(reflected,wallNormal);
          if(abs(denominator)>.0001){
            float distance=dot(targets[j].xyz-surface,wallNormal)/denominator;
            vec3 hit=surface+reflected*distance-targets[j].xyz;
            vec2 uv=vec2(dot(hit,axes[j].xyz)/axes[j].w+.5,.5-hit.y/targets[j].w);
            if(distance>0.&&distance<nearest&&min(uv.x,uv.y)>0.&&max(uv.x,uv.y)<1.){
              nearest=distance;imageUv=vec2((uv.x+float(j))/3.,uv.y);
              mask=smoothstep(0.,.035,uv.y)*smoothstep(0.,.035,1.-uv.y)*smoothstep(0.,.008,imageUv.x)*smoothstep(0.,.008,1.-imageUv.x);
            }
          }
        }
        if(nearest>999.)return vec3(0.);
        // Rougher timber spreads and dims the reflected image, retaining grain.
        float roughness=clamp(floorRoughness,0.,1.);
        float spread=mix(.0006,.024,roughness*roughness);
        vec2 blur=vec2(spread,spread*3.)*(1.+nearest*.09);
        vec3 reflectedColor=vec3(0.);
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
          float weight=(x==0?2.:1.)*(y==0?2.:1.);
          vec3 c=textureLod(wallImage,clamp(imageUv+vec2(float(x),float(y))*blur,0.,1.),2.+roughness*3.).rgb;
          if(isVideo>.5)c=sRGBTransferEOTF(vec4(c,1.)).rgb;
          reflectedColor+=c*weight/16.;
        }
        float grazing=pow(1.-clamp(dot(-ray,vec3(0.,1.,0.)),0.,1.),3.);
        return reflectedColor*floorMask*mask*(.07+.3*grazing)*exp(-nearest*.065)*reflectionStrength*(1.-roughness*.45);
      }
      vec3 lightAt(vec3 p){
        vec3 light=vec3(0.);
        for(int j=0;j<3;j++){
          vec3 normal=cross(axes[j].xyz,vec3(0.,1.,0.));
          float t=dot(p-source,normal)/dot(targets[j].xyz-source,normal);
          if(t>.04&&t<1.){
            vec3 hit=source+(p-source)/t-targets[j].xyz;
            vec2 uv=vec2(dot(hit,axes[j].xyz)/axes[j].w+.5,.5-hit.y/targets[j].w);
            vec2 edge=smoothstep(vec2(0.),vec2(.06),uv)*smoothstep(vec2(0.),vec2(.06),1.-uv);
            float aperture=edge.x*edge.y*smoothstep(.04,.18,t)*(1.-smoothstep(.9,1.,t));
            if(aperture>0.){
              vec3 c=textureLod(wallImage,vec2((uv.x+float(j))/3.,uv.y),3.).rgb;
              if(isVideo>.5)c=sRGBTransferEOTF(vec4(c,1.)).rgb;
              // Broad scattering makes the light visible without a solid cone shell.
              light+=c*aperture*.028/(.65+t*t);
            }
          }
        }
        return light;
      }
      void main(){
        vec4 color=texture2D(tDiffuse,vUv);
        if(enabled<.5){gl_FragColor=color;return;}
        float depth=texture2D(tDepth,vUv).r;
        vec4 p=inverseProjection*vec4(vUv*2.-1.,depth*2.-1.,1.);p/=p.w;
        vec3 surface=(cameraWorld*p).xyz,ray=normalize(surface-eye);
        float distanceToSurface=depth>.99999?50.:length(surface-eye);
        vec3 invRay=1./(ray+vec3(.000001));
        vec3 a=(volumeMin-eye)*invRay,b=(volumeMax-eye)*invRay;
        vec3 entry=min(a,b),exitPoint=max(a,b);
        float nearT=max(0.,max(entry.x,max(entry.y,entry.z)));
        float farT=min(distanceToSurface,min(exitPoint.x,min(exitPoint.y,exitPoint.z)));
        vec3 scattering=vec3(0.);
        if(farT>nearT){
          float stride=(farT-nearT)/float(marchSteps);
          for(int i=0;i<32;i++){if(i>=marchSteps)break;scattering+=lightAt(eye+ray*(nearT+(float(i)+.5)*stride))*stride;}
        }
        vec3 viewNormal=normalize(texture2D(tNormal,vUv).xyz*2.-1.);
        vec3 worldNormal=normalize(mat3(cameraWorld)*viewNormal);
        // Soft, local diffuse spill from the illuminated walls, including figures.
        // This is an irradiance approximation, not another projected floor image.
        vec3 bounce=vec3(0.);
        for(int j=0;j<3;j++){
          vec3 delta=surface-targets[j].xyz,normal=cross(axes[j].xyz,vec3(0.,1.,0.));
          float wallDistance=abs(dot(delta,normal));
          float u=dot(delta,axes[j].xyz)/axes[j].w+.5;
          float bottom=targets[j].y-targets[j].w*.5;
          float floorHeightDistance=min(abs(surface.y-bottom),abs(surface.y-figureFloor));
          float roomMask=step(volumeMin.x,surface.x)*step(surface.x,volumeMax.x)*step(volumeMin.z,surface.z)*step(surface.z,volumeMax.z);
          float floorReceiver=1.-smoothstep(.025,.12,floorHeightDistance);
          float bodyReceiver=(1.-floorReceiver)*smoothstep(figureFloor,figureFloor+.15,surface.y)*(1.-smoothstep(figureFloor+1.9,figureFloor+2.4,surface.y));
          vec3 towardWall=normalize(targets[j].xyz-surface+vec3(0.,.0001,0.));
          float diffuseResponse=.3+.7*max(0.,dot(worldNormal,towardWall));
          float floorMask=(floorReceiver+bodyReceiver*.55)*roomMask*(1.-smoothstep(2.,3.5,wallDistance))*smoothstep(0.,.1,u)*(1.-smoothstep(.9,1.,u));
          if(floorMask>0.){
            vec3 c=textureLod(wallImage,vec2((clamp(u,0.,1.)+float(j))/3.,.65),3.).rgb;
            if(isVideo>.5)c=sRGBTransferEOTF(vec4(c,1.)).rgb;
            bounce+=c*floorMask*diffuseResponse*exp(-wallDistance*.65)*.085;
          }
        }
        vec3 reflection=floorReflection(surface,ray,worldNormal);
        // Retain floor grain and grout in the reflected light instead of covering
        // them with another opaque image or a second coplanar floor mesh.
        vec3 floorResponse=clamp(vec3(.55)+color.rgb*.8,vec3(.55),vec3(.9));
        float visibility=figureVisibility(surface,worldNormal);
        gl_FragColor=vec4((color.rgb+(bounce*floorResponse+reflection*floorResponse)*enabled)*visibility+scattering*enabled,color.a);
      }`,});
    this.uniforms.tDepth.value=depth;
    this.uniforms.tNormal.value=normals;
    this.uniforms.figureMask.value=figures.target.texture;
    this.uniforms.wallImage=projection.imageSampler;
    this.uniforms.enabled=projection.enabled;
    this.uniforms.isVideo=projection.videoUniform;
    this.material.name='Depth-aware projection haze';
  }
  override render(...args:Parameters<ShaderPass['render']>):void{
    this.uniforms.marchSteps.value=graphicsQuality.settings.projection;
    this.uniforms.inverseProjection.value.copy(this.camera.projectionMatrixInverse);
    this.uniforms.cameraWorld.value.copy(this.camera.matrixWorld);
    this.uniforms.eye.value.copy(this.camera.position);
    super.render(...args);
  }
}
