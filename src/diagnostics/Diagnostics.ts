import Stats from 'stats.js';
import type { WebGLRenderer } from 'three';

export class Diagnostics {
  private readonly stats = new Stats();
  private lastUpdate = 0;
  private readonly fields = Object.fromEntries(['calls', 'triangles', 'geometries', 'textures'].map(key => [key, document.querySelector<HTMLElement>(`#metric-${key}`)!]));
  private readonly size = document.querySelector<HTMLElement>('#viewport-size')!;

  constructor() {
    this.stats.showPanel(0);
    this.stats.dom.style.position = 'static';
    this.stats.dom.style.cursor = 'default';
    this.stats.dom.style.pointerEvents = 'none';
    document.querySelector('#fps-panel')!.append(this.stats.dom);
  }

  begin(): void { this.stats.begin(); }

  end(renderer: WebGLRenderer, time: number): void {
    this.stats.end();
    if (time - this.lastUpdate < 250) return;
    this.lastUpdate = time;
    const { render, memory } = renderer.info;
    const values = { calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures };
    for (const [key, value] of Object.entries(values)) this.fields[key]!.textContent = value.toLocaleString();
    const canvas = renderer.domElement;
    this.size.textContent = `${canvas.clientWidth} × ${canvas.clientHeight} · ${renderer.getPixelRatio().toFixed(1)} DPR · WebGL 2`;
  }

  dispose(): void { this.stats.dom.remove(); }
}
