/** The HTML preview paints before the application bundle arrives. Progress is
 * weighted completed work, never a timer or a claim about downloaded bytes. */
export class StartupScreen {
  private readonly root = document.querySelector<HTMLElement>('#startup-screen')!;
  private readonly app = document.querySelector<HTMLElement>('#app')!;
  private readonly progress = this.root.querySelector<HTMLElement>('[role=progressbar]')!;
  private readonly percent = this.root.querySelector<HTMLElement>('.startup-percent')!;
  private readonly message = this.root.querySelector<HTMLElement>('.startup-message')!;
  private readonly button = this.root.querySelector<HTMLButtonElement>('button')!;
  private readonly observer: MutationObserver;
  private value = 0;
  private ready = false;
  private failed = false;

  constructor(viewport: HTMLElement) {
    this.button.addEventListener('click', this.enter);
    this.observer = new MutationObserver(() => {
      if (viewport.dataset.modelState === 'error') this.fail();
      else if (viewport.dataset.modelState === 'loaded' && !this.ready && !this.failed) {
        // Let the final rendered frame reach the browser before enabling entry.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (this.failed) return;
          this.ready = true;
          this.update(100, 'Your exhibition is ready.');
          this.root.dataset.state = 'ready';
          this.button.hidden = false;
          this.progress.setAttribute('aria-busy', 'false');
        }));
      }
    });
    this.observer.observe(viewport, { attributes: true, attributeFilter: ['data-model-state'] });
  }

  readonly update = (value: number, label: string): void => {
    if (this.failed) return;
    this.value = Math.max(this.value, Math.min(this.ready ? 100 : 99, Math.floor(value)));
    this.progress.setAttribute('aria-valuenow', String(this.value));
    this.percent.textContent = `${this.value}%`;
    this.root.style.setProperty('--loading-progress', String(this.value));
    this.message.textContent = label;
  };

  fail(): void {
    this.failed = true;
    this.root.dataset.state = 'error';
    this.message.textContent = 'The exhibition could not load. Please check your connection and try again.';
    this.progress.setAttribute('aria-busy', 'false');
    this.button.textContent = 'Try again';
    this.button.hidden = false;
  }

  private readonly enter = (): void => {
    if (this.failed) { location.reload(); return; }
    if (!this.ready) return;
    this.app.inert = false;
    this.root.hidden = true;
    window.dispatchEvent(new Event('exhibition-entered'));
    document.querySelector<HTMLCanvasElement>('#viewport > canvas')?.focus({ preventScroll: true });
  };

  dispose(): void {
    this.observer.disconnect();
    this.button.removeEventListener('click', this.enter);
  }
}
