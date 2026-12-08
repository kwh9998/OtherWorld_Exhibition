import { graphicsQuality } from './GraphicsQuality';
import { Color, DepthTexture, DirectionalLight, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/** Bounded single-scattering fog, stopped by scene depth and occluded by the sun map. */
export class AtriumAtmosphere extends ShaderPass {
  constructor(private readonly camera:PerspectiveCamera,private readonly sun:DirectionalLight,depth:DepthTexture){
    super({
      uniforms:{
        marchSteps:{value:64},tDiffuse:{value:null},tDepth:{value:null},tSunShadow:{value:null},
        inverseProjection:{value:new Matrix4()},cameraWorld:{value:new Matrix4()},shadowMatrix:{value:new Matrix4()},
        eye:{value:new Vector3()},sunDirection:{value:new Vector3()},sunColor:{value:new Color()},
        volumeMin:{value:new Vector3(-11,-.15,-11)},volumeMax:{value:new Vector3(9,4.5,10)},density:{value:.014},
      },
      vertexShader:`varying vec2 vUv;
        void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader:`precision highp float;
        varying vec2 vUv;
        uniform sampler2D tDiffuse,tDepth;
        uniform highp sampler2DShadow tSunShadow;
        uniform mat4 inverseProjection,cameraWorld,shadowMatrix;
        uniform vec3 eye,sunDirection,sunColor,volumeMin,volumeMax;
        uniform float density;uniform int marchSteps;
        float sunlight(vec3 p){
          vec4 projected=shadowMatrix*vec4(p,1.0);vec3 q=projected.xyz/projected.w;
          float valid=step(0.0,q.x)*step(q.x,1.0)*step(0.0,q.y)*step(q.y,1.0)*step(0.0,q.z)*step(q.z,1.0);
          // Fixed LOD derivatives keep the regular ray-march free of stochastic noise.
          return valid*textureGrad(tSunShadow,vec3(clamp(q.xy,vec2(0.001),vec2(.999)),q.z-.00003),vec2(0.0),vec2(0.0));
        }
        void main(){
          vec4 color=texture2D(tDiffuse,vUv);float depth=texture2D(tDepth,vUv).r;
          vec4 p=inverseProjection*vec4(vUv*2.0-1.0,depth*2.0-1.0,1.0);p/=p.w;
          vec3 surface=(cameraWorld*p).xyz;vec3 ray=normalize(surface-eye);
          float surfaceDistance=depth>.99999?50.0:length(surface-eye);
          vec3 invRay=1.0/(ray+vec3(.000001));
          vec3 a=(volumeMin-eye)*invRay,b=(volumeMax-eye)*invRay;
          vec3 entry=min(a,b),exitPoint=max(a,b);
          float nearT=max(0.0,max(entry.x,max(entry.y,entry.z)));
          float farT=min(surfaceDistance,min(exitPoint.x,min(exitPoint.y,exitPoint.z)));
          if(farT<=nearT){gl_FragColor=color;return;}
          float lengthInFog=max(0.0,farT-nearT);
          float segment=lengthInFog/float(marchSteps);
          float cosine=clamp(dot(-ray,sunDirection),-1.0,1.0),g=.28;
          float phase=(1.0-g*g)/pow(1.0+g*g-2.0*g*cosine,1.5);
          float transmittance=1.0;vec3 scattering=vec3(0.0);
          for(int i=0;i<64;i++){if(i>=marchSteps)break;
            vec3 samplePoint=eye+ray*(nearT+(float(i)+.5)*segment);
            vec3 boundary=min(samplePoint-volumeMin,volumeMax-samplePoint);
            float edge=smoothstep(0.0,.7,min(boundary.x,min(boundary.y,boundary.z)));
            float heightFalloff=exp(-max(samplePoint.y,0.0)*.08);
            float alpha=1.0-exp(-density*edge*heightFalloff*segment);
            vec3 incoming=vec3(.11,.085,.055)+sunColor*sunlight(samplePoint)*phase;
            scattering+=transmittance*alpha*incoming;
            transmittance*=1.0-alpha;
          }
          gl_FragColor=vec4(color.rgb*transmittance+scattering,color.a);
        }`,
    });
    // ShaderPass clones initial uniforms; bind the live, resized G-buffer depth
    // afterward so it does not clone an unallocated zero-sized depth texture.
    this.uniforms.tDepth.value=depth;
    this.material.name='Atrium depth and shadow aware atmosphere';
  }
  override render(...args:Parameters<ShaderPass['render']>):void{
    const depth=this.sun.shadow.map?.depthTexture;
    if(!depth)throw new Error('Sun depth map is unavailable for atmospheric scattering.');
    this.uniforms.tSunShadow.value=depth;
    this.uniforms.marchSteps.value=graphicsQuality.settings.fog;
    this.uniforms.inverseProjection.value.copy(this.camera.projectionMatrixInverse);
    this.uniforms.cameraWorld.value.copy(this.camera.matrixWorld);
    this.uniforms.shadowMatrix.value.copy(this.sun.shadow.matrix);
    this.uniforms.eye.value.copy(this.camera.position);
    this.uniforms.sunDirection.value.copy(this.sun.target.position).sub(this.sun.position).normalize();
    this.uniforms.sunColor.value.copy(this.sun.color).multiplyScalar(this.sun.intensity*.026);
    super.render(...args);
  }
}
