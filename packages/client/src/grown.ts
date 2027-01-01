import { soon } from './growth/living.ts';
import { MenuRoots, type Room } from './growth/menu.ts';
import { measure, type Page } from './menu.ts';

/** What each one says of itself. `opens`: whether the flower of that thing is open. */
export interface Look extends Omit<Page, 'box'> {
  opens: (i: number) => boolean;
}

/** A dialog as large as the window, on what grows out of the beast: the room, and what there is to read or to move. */
export class Grown {
  readonly roots: MenuRoots;
  private readonly box: HTMLElement;
  private readonly look: () => Look;
  /** With each change, once there is where to put things. */
  private readonly placed: (room: Room) => void;
  private isOn = false;
  private fitted = '';
  /** The window in which it was decided how much room things take. */
  private sized = '';
  private isDrawn = true;
  /** Whatever moves something of what is written moves what grows around it. */
  private readonly watch = new ResizeObserver(() => this.fit());

  constructor(box: HTMLElement, roots: HTMLElement, look: () => Look, placed: (room: Room) => void = () => {}) {
    this.box = box;
    this.roots = new MenuRoots(roots);
    this.look = look;
    this.placed = placed;
  }

  /** With the dialog already open, and each time that something of it changes. */
  show(): void {
    this.box.classList.add('grown');
    if (!this.isOn) for (const one of [this.box, ...this.box.children]) this.watch.observe(one);
    this.isOn = true;
    this.fit();
  }

  /** It goes back to the beast. The dialog is a window again. */
  hide(): void {
    this.isOn = false;
    this.fitted = this.sized = '';
    this.isDrawn = true;
    this.watch.disconnect();
    this.roots.leave();
    this.box.classList.remove('grown', 'carved', 'tight');
  }

  fit(): void {
    const { box } = this;
    if (!this.isOn || !this.isDrawn || !box.checkVisibility()) return;
    // What does not fit is said in less room: what is pressed is always on the screen.
    const size = `${innerWidth} ${innerHeight}`;
    // What came late is under the rest, which does not move for it: the page is only longer.
    if (size !== this.sized || !box.classList.contains('late')) {
      box.classList.remove('tight');
      box.classList.toggle('tight', box.scrollHeight > box.clientHeight);
    }
    this.sized = size;
    const { opens, ...page } = this.look(),
      room = measure({ box, ...page });
    const again = this.fitted !== '',
      fits = JSON.stringify(room);
    if (fits !== this.fitted) {
      this.fitted = fits;
      box.classList.toggle('carved', this.roots.grow(room, again));
      if (!again) {
        // What is chosen, and who is in each seat, once there is where to put it.
        this.isDrawn = false;
        return soon(() => {
          this.isDrawn = true;
          this.fit();
        });
      }
    }
    this.roots.open(opens, page.each);
    this.placed(room);
  }
}
