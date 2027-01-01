import { signOf, type Named } from './buttons.ts';

/** Seconds that it takes to read what is said of the gamepad. */
const READS = 6;

/** What each button does there, in order. */
export type Does = readonly (readonly [Named, string])[];

/** At the foot of the page: what each button does in a menu, and what there is to know of the gamepad itself. */
export class Foot {
  private readonly el = document.createElement('div');
  private readonly news = document.createElement('p');
  private says: Does | null = null;
  private over: Element | null = null;
  private timer = 0;
  private readonly write: (el: Element, text: string) => void;

  constructor(write: Foot['write']) {
    this.write = write;
    this.el.id = 'padFoot';
    // The buttons of the page already say what they do.
    this.el.ariaHidden = 'true';
    this.news.id = 'padNews';
    this.news.role = 'status';
    for (const el of [this.el, this.news]) {
      el.popover = 'manual';
      document.body.append(el);
    }
  }

  /** `over`: the page that is open, over which it goes. Null: nothing. */
  show(says: Does | null, over: Element | null): void {
    if (says === this.says && over === this.over) return;
    this.says = says;
    // What was open before is under the page that has just opened.
    if (over !== this.over) {
      this.over = over;
      if (this.news.matches(':popover-open')) raise(this.news);
    }
    if (!says) return this.el.hidePopover();
    this.el.replaceChildren(
      ...says.map(([name, text]) => {
        const one = document.createElement('span');
        this.write(one, `${signOf(name)} ${text}`);
        return one;
      }),
    );
    raise(this.el);
  }
  /** Another family of buttons: with the next one it is written again. */
  forget(): void {
    this.says = null;
  }

  tell(text: string): void {
    this.news.textContent = text;
    raise(this.news);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.news.hidePopover(), READS * 1000);
  }
}
/** Over all that is open. */
function raise(el: HTMLElement): void {
  el.hidePopover();
  el.showPopover();
}
