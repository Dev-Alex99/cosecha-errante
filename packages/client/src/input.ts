import { Btn, CROP_COUNT } from '@ce/shared';

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/** Estado de teclado y ratón. Los toques más cortos que un tick se guardan para no perderlos. */
export class Controls {
  crop = 0;
  mouseX = 0;
  mouseY = 0;
  enabled = false;
  private readonly held = new Set<string>();
  private tapped = 0;

  constructor(surface: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey) return;
      const n = e.code.startsWith('Digit') ? Number(e.code.slice(5)) : 0;
      if (n >= 1 && n <= CROP_COUNT) this.crop = n - 1;
      if (e.code === 'Space') {
        this.tapped |= Btn.Dash;
        e.preventDefault();
      }
      if (e.code === 'KeyE') this.tapped |= Btn.Interact;
      if (e.code in MOVE) e.preventDefault();
      this.held.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    addEventListener('pointermove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    surface.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      this.held.add(`Mouse${e.button}`);
      this.tapped |= e.button === 0 ? Btn.Fire : e.button === 2 ? Btn.Use : 0;
    });
    addEventListener('pointerup', (e) => this.held.delete(`Mouse${e.button}`));
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener(
      'wheel',
      (e) => {
        if (this.enabled) this.crop = (this.crop + (e.deltaY > 0 ? 1 : CROP_COUNT - 1)) % CROP_COUNT;
      },
      { passive: true },
    );
  }

  sample(): { mx: number; my: number; buttons: number } {
    if (!this.enabled) {
      this.tapped = 0;
      return { mx: 0, my: 0, buttons: 0 };
    }
    let x = 0,
      y = 0;
    for (const k of this.held) {
      const m = MOVE[k];
      if (m) {
        x += m[0];
        y += m[1];
      }
    }
    x = Math.sign(x);
    y = Math.sign(y);
    const k = x && y ? 90 : 127;
    let buttons = this.tapped;
    this.tapped = 0;
    if (this.held.has('Mouse0')) buttons |= Btn.Fire;
    if (this.held.has('Mouse2')) buttons |= Btn.Use;
    if (this.held.has('KeyE')) buttons |= Btn.Interact;
    return { mx: x * k, my: y * k, buttons };
  }
}
