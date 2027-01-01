/** As much of an element as what grows on the page touches, with what is inside. */
export class Fake {
  readonly tag: string;
  private text = '';
  get textContent(): string {
    return this.children.map(({ textContent }) => textContent).join('') + this.text;
  }
  /** As in a page, it takes the place of all that there was inside. */
  set textContent(text: string) {
    this.text = text;
    this.children.length = 0;
  }
  className = '';
  children: Fake[] = [];
  width = 0;
  height = 0;
  readonly dataset = {};
  readonly attributes = new Map<string, string>();
  readonly vars: string[] = [];
  readonly values = new Map<string, string>();
  readonly style: Record<string, unknown> = {
    setProperty: this.setVar.bind(this),
    removeProperty: (name: string) => void this.values.delete(name),
  };
  readonly animated: Keyframe[][] = [];
  readonly ends: (() => void)[] = [];
  /** How much there is on it each time that it is painted. */
  readonly painted: number[] = [];
  private readonly classes = new Set<string>();
  readonly classList = {
    add: (name: string) => void this.classes.add(name),
    remove: (name: string) => void this.classes.delete(name),
    contains: (name: string) => this.classes.has(name),
    toggle: (name: string, on: boolean) => {
      if (on) this.classes.add(name);
      else this.classes.delete(name);
    },
  };
  private parent: Fake | null = null;

  constructor(tag = 'div') {
    this.tag = tag;
  }
  private setVar(name: string, value: string): void {
    this.vars.push(name);
    this.values.set(name, value);
  }
  append(...more: Fake[]): void {
    for (const one of more) one.parent = this;
    this.children.push(...more);
  }
  before(...more: Fake[]): void {
    if (!this.parent) return;
    for (const one of more) one.parent = this.parent;
    this.parent.children.splice(this.parent.children.indexOf(this), 0, ...more);
  }
  readonly listeners = new Map<string, () => void>();
  addEventListener(type: string, done: () => void): void {
    this.listeners.set(type, done);
  }
  prepend(...more: Fake[]): void {
    this.children.unshift(...more);
  }
  get firstChild(): Fake | null {
    return this.children[0] ?? null;
  }
  replaceChildren(...all: Fake[]): void {
    this.children = [];
    this.append(...all);
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((one) => one !== this);
  }
  replaceWith(...more: Fake[]): void {
    this.before(...more);
    this.remove();
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  getBoundingClientRect(): object {
    return { left: 100, top: 50, right: 140, bottom: 60, width: 40, height: 10 };
  }
  animate(frames: Keyframe[]): object {
    this.animated.push(frames);
    return { addEventListener: (_: string, done: () => void) => void this.ends.push(done) };
  }
  toDataURL(): string {
    return '';
  }
  getContext(): object {
    return {
      clearRect() {},
      drawImage() {},
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: ({ data }: { data: Uint8ClampedArray }) =>
        void this.painted.push(new Uint32Array(data.buffer).reduce((sum, pixel) => sum + Number(pixel !== 0), 0)),
    };
  }
}
