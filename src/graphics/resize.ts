import { graphicsQuality } from './GraphicsQuality';
import type { PerspectiveCamera, WebGLRenderer } from 'three';

export function observeViewport(container: HTMLElement, renderer: WebGLRenderer, camera: PerspectiveCamera): () => void {
  const resize = () => {
    const { width, height } = container.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, graphicsQuality.settings.maxDpr));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (typeof camera.userData.horizontalFov === 'number') camera.fov = 2 * Math.atan(Math.tan(camera.userData.horizontalFov * Math.PI / 360) / camera.aspect) * 180 / Math.PI;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  window.addEventListener('resize', resize);
  window.addEventListener('exhibition-quality-change',resize);
  resize();
  return () => { observer.disconnect(); window.removeEventListener('resize', resize);window.removeEventListener('exhibition-quality-change',resize); };
}
