import { ShaderChunk } from 'three';

/** Fixed 3x3 tent PCF: no screen-space random rotation or visible grain. */
export function installStableShadowFilter(): void {
  const source=ShaderChunk.shadowmap_pars_fragment;
  if(source.includes('vec2 stepUv='))return;
  // Distribution builds strip GLSL comments; anchor to executable code.
  const start=source.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;',source.indexOf('float getShadow( sampler2DShadow'));
  const end=source.indexOf(') * 0.2;',start);
  if(start<0||end<0)throw new Error('The installed Three.js shadow filter changed; review the stable PCF adapter.');
  ShaderChunk.shadowmap_pars_fragment=source.slice(0,start)+`
    // WEB_STABLE_TENT_PCF: 9 hardware-filtered samples, normalized tent weights.
    vec2 stepUv=vec2(shadowRadius)/shadowMapSize;
    shadow=(
      texture(shadowMap,vec3(shadowCoord.xy+vec2(-1.0,-1.0)*stepUv,shadowCoord.z))+
      2.0*texture(shadowMap,vec3(shadowCoord.xy+vec2(0.0,-1.0)*stepUv,shadowCoord.z))+
      texture(shadowMap,vec3(shadowCoord.xy+vec2(1.0,-1.0)*stepUv,shadowCoord.z))+
      2.0*texture(shadowMap,vec3(shadowCoord.xy+vec2(-1.0,0.0)*stepUv,shadowCoord.z))+
      4.0*texture(shadowMap,vec3(shadowCoord.xy,shadowCoord.z))+
      2.0*texture(shadowMap,vec3(shadowCoord.xy+vec2(1.0,0.0)*stepUv,shadowCoord.z))+
      texture(shadowMap,vec3(shadowCoord.xy+vec2(-1.0,1.0)*stepUv,shadowCoord.z))+
      2.0*texture(shadowMap,vec3(shadowCoord.xy+vec2(0.0,1.0)*stepUv,shadowCoord.z))+
      texture(shadowMap,vec3(shadowCoord.xy+vec2(1.0,1.0)*stepUv,shadowCoord.z))
    )/16.0;`+source.slice(end+') * 0.2;'.length);
}
