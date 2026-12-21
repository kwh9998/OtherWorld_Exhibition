/** Lightweight, non-modal help. It never owns camera or movement state. */
export class NavigationGuide {
  private readonly root = document.createElement('div');
  private readonly panel = document.createElement('section');
  private readonly help = document.createElement('button');
  private readonly close = document.createElement('button');
  private readonly sessionKey = 'otherworld.navigation-guide.v1';
  constructor(private readonly canvas: HTMLCanvasElement | null) {
    this.root.className = 'navigation-guide'; this.root.hidden = true;
    this.help.type = 'button'; this.help.className = 'navigation-help glass-control';
    this.help.setAttribute('aria-label', 'How to Navigate'); this.help.title = 'How to Navigate';
    this.help.setAttribute('aria-controls', 'navigation-guide'); this.help.setAttribute('aria-expanded', 'false');
    this.help.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><circle cx="12" cy="12" r="8.5"/><path d="M9.8 9a2.3 2.3 0 0 1 4.5.6c0 1.8-2.3 1.9-2.3 3.7M12 16.5v.2"/></svg>';
    this.panel.id = 'navigation-guide'; this.panel.className = 'navigation-guide-panel glass-surface';
    this.panel.hidden = true; this.panel.setAttribute('role', 'region'); this.panel.setAttribute('aria-labelledby', 'navigation-guide-title');
    this.panel.innerHTML = `<h2 id="navigation-guide-title">How to Navigate</h2>
      <div class="navigation-guide-sections">
        <section><h3>Move</h3><div class="guide-keyboard" role="img" aria-label="W: move forward. A: move left. S: move backward. D: move right."><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><p>WASD or arrow keys</p></section>
        <section><h3>Look Around</h3><svg class="guide-mouse" viewBox="0 0 100 66" fill="none" aria-hidden="true"><path d="M43 22v-6a7 7 0 0 1 14 0v6M38 31a12 12 0 0 1 24 0v14a12 12 0 0 1-24 0V31Z"/><path d="M50 20v12M38 33h24M28 37H10m0 0 5-5m-5 5 5 5m57-5h18m0 0-5-5m5 5-5 5"/><path class="guide-mouse-pressed" d="M39 31a11 11 0 0 1 10-11v12H39Z"/></svg><p>Click and drag the scene</p></section>
      </div><p class="guide-secondary">Scroll to zoom · Click artworks to explore</p>`;
    if (matchMedia('(pointer: coarse)').matches) {
      const sections = this.panel.querySelectorAll('.navigation-guide-sections section');
      sections[0].innerHTML = '<h3>Move</h3><div class="guide-touch" aria-hidden="true">&#8593;</div><p>Left thumb: slide and hold to walk</p>';
      sections[1].innerHTML = '<h3>Look Around</h3><div class="guide-touch" aria-hidden="true">&#8596;</div><p>Right thumb: drag to look around</p>';
      this.panel.querySelector('.guide-secondary')!.textContent = 'Lift your left thumb to stop \u00b7 Tap artworks to explore';
    }
    this.close.type = 'button'; this.close.className = 'guide-close glass-control'; this.close.setAttribute('aria-label', 'Close navigation guide'); this.close.textContent = '\u00d7';
    this.panel.append(this.close); this.root.append(this.help, this.panel); document.querySelector('#app')!.append(this.root);
    this.help.addEventListener('click', this.toggle); this.close.addEventListener('click', this.dismiss);
    for (const name of ['pointerdown', 'pointerup', 'pointermove', 'click', 'wheel']) this.root.addEventListener(name, this.stop);
    window.addEventListener('exhibition-entered', this.onEntered); window.addEventListener('keydown', this.onKey, true);
  }
  private readonly stop = (event: Event) => event.stopPropagation();
  private readonly onEntered = () => {
    this.root.hidden = false;
    let seen = false; try { seen = sessionStorage.getItem(this.sessionKey) === 'seen'; } catch { /* Memory-only for denied storage. */ }
    if (!seen) { this.show(false); try { sessionStorage.setItem(this.sessionKey, 'seen'); } catch { /* Help remains usable. */ } }
  };
  private show(focus: boolean) { if (focus) window.dispatchEvent(new Event('exhibition-navigation-help')); this.panel.hidden = false; this.help.setAttribute('aria-expanded', 'true'); if (focus) this.close.focus({preventScroll:true}); }
  private readonly toggle = () => { if (this.panel.hidden || document.querySelector('#viewport')?.getAttribute('data-design-insights-open') === 'true') this.show(true); else this.dismiss(); };
  private readonly dismiss = () => { this.panel.hidden = true; this.help.setAttribute('aria-expanded', 'false'); this.help.focus({preventScroll:true}); };
  private readonly onKey = (event: KeyboardEvent) => {
    // Escape belongs to the active artwork/Insights panel first.
    if (event.code !== 'Escape' || this.panel.hidden || document.querySelector('#viewport')?.getAttribute('data-exhibit-panel') === 'open' || document.querySelector('#viewport')?.getAttribute('data-design-insights-open') === 'true') return;
    event.preventDefault(); event.stopImmediatePropagation(); this.dismiss(); this.canvas?.focus({preventScroll:true});
  };
  dispose() { window.removeEventListener('exhibition-entered', this.onEntered); window.removeEventListener('keydown', this.onKey, true); this.root.remove(); }
}
