import { configureTextureLoading } from '../assets/textures';
import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three';
import { installStableShadowFilter } from './stableShadowFilter';
import { installCompactSpotLights } from './compactSpotLights';

export function createRenderer(): WebGLRenderer {
  installStableShadowFilter();
  installCompactSpotLights();
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  configureTextureLoading(renderer);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute('aria-label', 'Exported Unreal architecture with lighting and ground shadows');
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('tabindex', '0');
  return renderer;
}
