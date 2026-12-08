import { ShaderChunk } from 'three';

/** Keep the bounded sampler loop unrolled; evaluate extra always-on lights in one loop. */
export function installCompactSpotLights():void {
  const source=ShaderChunk.lights_fragment_begin;
  if(source.includes('WEB_ALWAYS_ON_SPOTS'))return;
  const start=source.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'),end=source.indexOf('#if ( NUM_SUN_LIGHTS > 0 )',start);
  if(start<0||end<0)throw new Error('Review the installed Three.js spotlight shader adapter.');
  const original=source.slice(start,end);
  ShaderChunk.lights_fragment_begin=source.slice(0,start)+`
  // WEB_ALWAYS_ON_SPOTS: avoid duplicating the physical BRDF for every distant lamp.
  #if NUM_SPOT_LIGHT_MAPS == 0
  #if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
    SpotLight spotLight;
    #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
      SpotLightShadow spotLightShadow;
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
        spotLight=spotLights[i];
        getSpotLightInfo(spotLight,geometryPosition,directLight);
        spotLightShadow=spotLightShadows[i];
        directLight.color*=(directLight.visible&&receiveShadow)?getShadow(spotShadowMap[i],spotLightShadow.shadowMapSize,spotLightShadow.shadowIntensity,spotLightShadow.shadowBias,spotLightShadow.shadowRadius,vSpotLightCoord[i]):1.0;
        RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
      }
      #pragma unroll_loop_end
    #endif
    for(int localIndex=NUM_SPOT_LIGHT_SHADOWS;localIndex<NUM_SPOT_LIGHTS;localIndex++){
      spotLight=spotLights[localIndex];
      getSpotLightInfo(spotLight,geometryPosition,directLight);
      #ifdef USE_PERSISTENT_SPOT_ATLAS
        if(directLight.visible&&receiveShadow)directLight.color*=persistentSpotVisibility(localIndex,geometryPosition,geometryNormal);
      #endif
      if(directLight.visible)RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
    }
  #endif
  #else
  ${original}
  #endif
  `+source.slice(end);
}
