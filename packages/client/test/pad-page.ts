import { vi } from 'vitest';

type Rect = [x: number, y: number, width: number, height: number];
/** As much of an event as the page looks at. */
type Happening = Record<string, unknown> & { type: string; code?: string };

/** One of the parts that the page has of a selector: `tag#id.class[attr="value"]:disabled`. */
const ONE = /([#.]?[\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|:not\(\[([\w-]+)\]\)|:not\(\.([\w-]+)\)|(:[\w-]+)/g;
function isOne(el: El, sel: string): boolean {
  for (const [, name, attribute, value, without, unlike, state] of sel.matchAll(ONE)) {
    if (name?.startsWith('#') ? el.id !== name.slice(1) : false) return false;
    if (name?.startsWith('.') ? !el.classList.contains(name.slice(1)) : false) return false;
    if (name && !/^[#.]/.test(name) && el.tag !== name) return false;
    if (attribute && (value === undefined ? !el.has(attribute) : el.at(attribute) !== value)) return false;
    if (without && el.has(without)) return false;
    if (unlike && el.classList.contains(unlike)) return false;
    if (state === ':disabled' && !el.disabled) return false;
    if (state === ':popover-open' && !el.isShown) return false;
  }
  return true;
}

/** An element with what the menus touch of it. There is no browser here, so where each one is has to be said. */
export class El {
  readonly tag: string;
  id = '';
  type = '';
  value = '';
  href = '';
  hidden = false;
  open = false;
  disabled = false;
  isShown = false;
  textContent = '';
  offsetLeft = 0;
  rect: Rect = [0, 0, 0, 0];
  children: El[] = [];
  parent: El | null = null;
  autofocus = false;
  readonly dataset: Record<string, string> = {};
  readonly style = { setProperty() {} };
  /** What has been pressed, typed or written in it, in order. */
  readonly told: string[] = [];
  onclick: (() => void) | null = null;
  private readonly classes = new Set<string>();
  readonly classList = {
    add: (name: string) => void this.classes.add(name),
    remove: (name: string) => void this.classes.delete(name),
    contains: (name: string) => this.classes.has(name) || this.className === name,
    toggle: (name: string, on: boolean) => {
      if (on) this.classes.add(name);
      else this.classes.delete(name);
    },
  };
  className = '';

  constructor(
    tag = 'div',
    has: Partial<Pick<El, 'id' | 'type' | 'value' | 'rect' | 'hidden' | 'autofocus'>> = {},
    inside: El[] = [],
  ) {
    this.tag = tag;
    Object.assign(this, has);
    this.append(...inside);
  }
  get parentElement(): El | null {
    return this.parent;
  }
  has(attribute: string): boolean {
    return Boolean(this.at(attribute));
  }
  at(attribute: string): unknown {
    if (attribute.startsWith('data-')) return this.dataset[attribute.slice(5)];
    return (this as unknown as Record<string, unknown>)[attribute];
  }

  append(...more: El[]): void {
    for (const one of more) if (one instanceof El) one.parent = this;
    this.children.push(...more.filter((one) => one instanceof El));
  }
  prepend(one: El): void {
    one.parent = this;
    this.children.unshift(one);
  }
  setAttribute(): void {}
  addEventListener(): void {}
  after(one: El): void {
    this.parent!.append(one);
  }
  replaceChildren(...all: El[]): void {
    this.children = [];
    this.append(...all);
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((one) => one !== this);
    this.parent = null;
  }
  private all(): El[] {
    return this.children.flatMap((one) => [one, ...one.all()]);
  }
  matches(sel: string): boolean {
    return sel.split(', ').some((one) => {
      const steps = one.split(' ');
      if (!isOne(this, steps.pop()!)) return false;
      return steps.every((above) => this.parent?.closest(above));
    });
  }
  closest(sel: string): El | null {
    return this.matches(sel) ? this : (this.parent?.closest(sel) ?? null);
  }
  contains(one: unknown): boolean {
    return one === this || this.children.some((child) => child.contains(one));
  }
  querySelectorAll(sel: string) {
    const all = this.all().filter((one) => one.matches(sel));
    return Object.assign(all, { item: (i: number) => all[i] ?? null });
  }
  querySelector(sel: string): El | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  checkVisibility(): boolean {
    return !this.hidden && (this.tag !== 'dialog' || this.open) && (this.parent?.checkVisibility() ?? true);
  }
  getBoundingClientRect() {
    const [left, top, width, height] = this.rect;
    return { left, top, right: left + width, bottom: top + height, width, height };
  }
  scrollIntoView(): void {}
  focus(): void {
    page.focused = this;
    fire('focusin', { target: this });
  }
  click(): void {
    this.told.push('click');
    this.onclick?.();
  }
  close(): void {
    this.open = false;
  }
  showPopover(): void {
    this.isShown = true;
  }
  hidePopover(): void {
    this.isShown = false;
  }
  stepUp(): void {
    this.value = String(Number(this.value) + 1);
  }
  stepDown(): void {
    this.value = String(Number(this.value) - 1);
  }
  dispatchEvent({ type, code }: Happening): void {
    if (type !== 'keyup') this.told.push(code ?? type);
  }
  getContext(): object {
    return { putImageData() {} };
  }
  toDataURL(): string {
    return '';
  }
}

const page = { focused: null as El | null };
const heard = new Map<string, ((event: Happening) => void)[]>();
/** Something happens in the page, by somebody's hand. */
export function fire(type: string, event: Record<string, unknown> = {}): void {
  for (const tell of heard.get(type) ?? []) tell({ type, isTrusted: true, ...event });
}

/** Puts in the place of the page one with that inside. Returns what its focus has, and how its frames go by. */
export function pageWith(body: El) {
  page.focused = body;
  heard.clear();
  const frames: ((now: number) => void)[] = [];
  let now = 0;
  const document = {
    body,
    hidden: false,
    hasFocus: () => true,
    get activeElement() {
      return page.focused;
    },
    createElement: (tag: string) => new El(tag),
    querySelector: (sel: string) => body.querySelector(sel),
    querySelectorAll: (sel: string) => body.querySelectorAll(sel),
    getElementsByTagName: (tag: string) => body.querySelectorAll(tag),
    elementFromPoint: (_x: number, _y: number): El | null => null,
  };
  /** Only those with that tag are one of them. */
  const only = (...tags: string[]) => ({
    [Symbol.hasInstance]: (one: unknown) => one instanceof El && (tags.length === 0 || tags.includes(one.tag)),
  });
  vi.stubGlobal('document', document);
  vi.stubGlobal('HTMLElement', only());
  vi.stubGlobal('HTMLInputElement', only('input'));
  vi.stubGlobal('HTMLDialogElement', only('dialog'));
  vi.stubGlobal('window', { setTimeout: () => 0 });
  vi.stubGlobal(
    'ImageData',
    class {
      readonly data: Uint8ClampedArray;
      constructor(width: number, height: number) {
        this.data = new Uint8ClampedArray(4 * width * height);
      }
    },
  );
  vi.stubGlobal(
    'KeyboardEvent',
    class {
      readonly type: string;
      constructor(type: string, more: object) {
        this.type = type;
        Object.assign(this, more);
      }
    },
  );
  vi.stubGlobal('addEventListener', (type: string, tell: (event: Happening) => void) => {
    heard.set(type, [...(heard.get(type) ?? []), tell]);
  });
  vi.stubGlobal('requestAnimationFrame', (tell: (now: number) => void) => frames.push(tell));
  vi.stubGlobal('performance', { now: () => now });
  return {
    document,
    get focused(): string {
      return page.focused!.id;
    },
    /** That many frames, of a sixtieth of a second. */
    pass(count = 1): void {
      for (let i = 0; i < count; i++) {
        now += 1000 / 60;
        for (const tell of frames.splice(0)) tell(now);
      }
    },
  };
}
