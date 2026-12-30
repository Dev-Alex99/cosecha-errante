import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BEAST, Crop, Leg, World, decodeSnapshot, encodeSnapshot } from '@ce/shared';
import type { Assets } from '../src/art/atlas.ts';
import { SCREEN_CARDS } from '../src/entities/screen.ts';
import { scatter } from '../src/growth/bits.ts';
import { growAll } from '../src/growth/living.ts';
import { Hud } from '../src/hud.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

/** As much of an element as what grows on the page touches, with what is inside. */
class Fake {
  readonly tag: string;
  textContent = '';
  className = '';
  children: Fake[] = [];
  width = 0;
  height = 0;
  readonly dataset = {};
  readonly attributes = new Map<string, string>();
  readonly vars: string[] = [];
  readonly style: Record<string, unknown> = { setProperty: (name: string) => void this.vars.push(name) };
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
  append(...more: Fake[]): void {
    for (const one of more) one.parent = this;
    this.children.push(...more);
  }
  prepend(...more: Fake[]): void {
    this.children.unshift(...more);
  }
  replaceChildren(...all: Fake[]): void {
    this.children = all;
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((one) => one !== this);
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
      putImageData: ({ data }: { data: Uint8ClampedArray }) =>
        void this.painted.push(new Uint32Array(data.buffer).reduce((sum, pixel) => sum + Number(pixel !== 0), 0)),
    };
  }
}

const page = new Map<string, Fake>();
const at = (sel: string): Fake => page.get(sel) ?? page.set(sel, new Fake()).get(sel)!;
const body = new Fake();
let calm: boolean, root: Fake;
beforeEach(() => {
  page.clear();
  body.replaceChildren();
  root = new Fake();
  calm = false;
  vi.stubGlobal('document', {
    querySelector: at,
    createElement: (tag: string) => new Fake(tag),
    documentElement: root,
    body,
  });
  vi.stubGlobal(
    'ImageData',
    class {
      readonly data: Uint8ClampedArray;
      constructor(width: number, height: number) {
        this.data = new Uint8ClampedArray(4 * width * height);
      }
    },
  );
  vi.stubGlobal('matchMedia', () => ({ matches: calm }));
  vi.stubGlobal('window', { setTimeout: () => 0 });
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '2px' }));
});
afterEach(() => {
  // What was still growing would go on in the next one.
  growAll(9);
  growAll(9);
  vi.unstubAllGlobals();
});

function table() {
  const hud = new Hud({ image: () => ({ width: 8, height: 8 }) } as unknown as Assets);
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.enemies = [];
  const see = (change: () => void = () => {}, crop: number = Crop.Corn): void => {
    change();
    hud.update(decodeSnapshot(encodeSnapshot(w)), 0, crop, '', false);
  };
  see();
  return { hud, w, me: w.players.get(0)!, see };
}
/** What is cut off that part from its end, in %. */
const cut = ({ style }: Fake): number => Number(/inset\(0 ([\d.]+)%/.exec(String(style.clipPath))![1]);
/** The canvas of the flower that opens there. */
const flowerOf = ({ children }: Fake): Fake => children.find((one) => one.classList.contains('flower'))!;
/** How much of it is seen once it has finished with what it was doing. */
const seen = (one: Fake): number => {
  growAll(9);
  growAll(9);
  return one.painted.at(-1) ?? 0;
};

it.each([
  ['.bar.heart', 'beastHp', BEAST.hp],
  ['.bar.food', 'food', BEAST.foodMax],
] as const)(
  'la savia de %s llega hasta donde queda, y lo que se acaba de perder se ve un momento',
  (sel, what, all) => {
    const { w, see } = table();
    see(() => (w[what] = all));
    const [bar, sap] = [at(sel), at(`${sel} i`)];
    const lost = bar.children.find(({ tag }) => tag === 'u')!;
    const whole = cut(sap);
    expect(whole).toBeLessThan(5);
    // Whoever comes in when there is already little has lost nothing.
    expect(lost.animated).toEqual([]);
    see(() => (w[what] = all / 2));
    expect(cut(sap)).toBeCloseTo(whole + (74 / 90) * 50, 0);
    expect(bar.attributes.get('aria-valuenow')).toBe('50');
    // From where it was to where it is, and in the end it is no longer seen.
    const [, right, left] = /inset\(0 ([\d.]+)% 0 ([\d.]+)%\)/.exec(String(lost.style.clipPath))!.map(Number);
    expect([right, 100 - left]).toEqual([whole, cut(sap)]);
    expect(lost.animated.map((frames) => frames.map(({ opacity }) => opacity))).toEqual([[1, 1, 0]]);
    // What is won is not lost.
    see(() => (w[what] = all * 0.75));
    expect(cut(sap)).toBeLessThan(whole + 25);
    expect(lost.animated).toHaveLength(1);
    calm = true;
    see(() => (w[what] = all * 0.6));
    expect(lost.animated).toHaveLength(1);
  },
);

it('la vida de quien juega son diez hojas, y solo se van todas cuando no queda nada', () => {
  const { me, see } = table();
  const leaves = at('.bar.me i').children.filter(({ tag }) => tag === 'b');
  const left = (): number => leaves.filter(({ classList }) => !classList.contains('off')).length;
  expect([leaves.length, left()]).toEqual([10, 10]);
  const after = (hp: number): number => {
    see(() => (me.hp = hp));
    return left();
  };
  expect([71, 70, 1, 0, 100].map(after)).toEqual([8, 7, 1, 0, 10]);
  // Those that go are the last ones, so that what is left is always in the same place.
  after(30);
  expect(leaves.map(({ classList }) => classList.contains('off')).lastIndexOf(false)).toBe(2);
});

it('las flores se abren cuando la bestia está contenta y se cierran cuando deja de estarlo', () => {
  const { w, see } = table();
  const flowers = ['#content', '#fast'].map((sel) => flowerOf(at(sel)));
  const open = (): boolean[] => flowers.map((flower) => seen(flower) > 0);
  see(() => Object.assign(w, { food: BEAST.wellFed + 5, content: true }));
  expect(open()).toEqual([true, true]);
  see(() => (w.food = BEAST.content + 1));
  expect(open()).toEqual([true, false]);
  see(() => Object.assign(w, { food: 30, content: false }));
  expect(open()).toEqual([false, false]);
});

it('la flor de los cultivos está sobre el que se lleva en la mano', () => {
  const { see } = table();
  const slots = at('#slots').children;
  const open = (): boolean[] => slots.map((slot) => seen(flowerOf(slot)) > 0);
  const on = (): boolean[] => slots.map(({ classList }) => classList.contains('on'));
  expect([open(), on()]).toEqual([
    [true, false, false],
    [true, false, false],
  ]);
  see(() => {}, Crop.Pumpkin);
  expect([open(), on()]).toEqual([
    [false, false, true],
    [false, false, true],
  ]);
});

it('el tallo del viaje florece hasta donde va la bestia, y cambia de flores en cada tramo', () => {
  const { w, see } = table();
  const [route, walked] = [at('#route'), at('#route i')];
  const beast = route.children.find(({ tag }) => tag === 'u')!;
  expect(beast.children).toHaveLength(1);
  see(() => (w.distance = BEAST.journey / 4));
  expect([cut(walked), beast.style.left]).toEqual([75, '25%']);
  const [road] = walked.children;
  expect(road.painted[0]).toBeGreaterThan(50);
  see(() => (w.leg = Leg.LastNight));
  expect(walked.children).toHaveLength(1);
  expect(walked.children[0]).not.toBe(road);
});

it('la flor del final se abre si la bestia llega antes de la noche', () => {
  const { w, see } = table();
  const goal = flowerOf(at('#route b'));
  expect(seen(goal)).toBe(0);
  see(() => (w.distance = BEAST.journey - 1));
  expect(seen(goal)).toBeGreaterThan(50);
});

it('las hojas sobre las que se escribe están antes que lo que se escribe en ellas', () => {
  table();
  expect(root.vars).toEqual(['--leaf', '--leaf-lit', '--leaf-red']);
});

it('dar de comer suelta migas, y lo que la bestia ya tenía al entrar no', () => {
  const { w, see } = table();
  expect(body.children).toEqual([]);
  see(() => (w.food -= 30));
  // What it gains by itself is not a meal.
  see(() => (w.food += 1));
  expect(body.children).toEqual([]);
  see(() => (w.food += 6));
  expect(body.children).toHaveLength(SCREEN_CARDS.fed.bits.many);
});

it('el almacén se pinta otra vez cuando cambia lo que hay', () => {
  const { w, see } = table();
  const [row] = at('#beads').children;
  const { length } = row.painted;
  see();
  expect(row.painted).toHaveLength(length);
  see(() => (w.stock = [0, 0, 1]));
  expect(row.painted.length).toBeGreaterThan(length);
});

it('la noche se dice en letras que crecen, y quien escucha la página la oye en el mismo aviso', () => {
  const { hud } = table();
  const [title, banner] = [at('#title'), at('#banner')];
  hud.banner('Vienen a por el calor de la bestia', 3, 'Noche 2');
  const [heard] = banner.children;
  expect([heard.className, heard.textContent]).toEqual(['heard', 'Noche 2. ']);
  expect([title.classList.contains('show'), banner.classList.contains('under')]).toEqual([true, true]);
  const [letters] = title.children;
  // In a window 720 px high, with 2 px for each of its own.
  expect(letters.height).toBeGreaterThan(30);
  expect(letters.width).toBeLessThanOrEqual((1280 * 0.62) / 2 + 1);
  expect(seen(letters)).toBeGreaterThan(200);
  // The same word again does not start from nothing.
  hud.banner('Otra cosa', 3, 'Noche 2');
  expect(title.children[0]).toBe(letters);
  // What comes next has no word: the letters go back.
  hud.banner('¡Maíz despierta!');
  expect([title.classList.contains('show'), banner.classList.contains('under')]).toEqual([false, false]);
  expect(seen(letters)).toBe(0);
  // On another night it grows again, and when its time is over it goes by itself.
  hud.banner('Vienen a por el calor de la bestia', 3, 'Noche 2');
  expect(title.children[0]).not.toBe(letters);
  hud.unsay('Vienen a por el calor de la bestia');
  expect(title.classList.contains('show')).toBe(false);
});

it('la palabra más larga no llega a lo que se lee en las esquinas, tampoco en una ventana pequeña', () => {
  const { hud } = table();
  vi.stubGlobal('innerWidth', 844);
  vi.stubGlobal('innerHeight', 390);
  hud.banner('Las plantas crecen despacio', 5, 'Tierras heladas');
  // With 2 px for each of its own. The clock and the names of the team take up to 200 px of each side.
  const { width } = at('#title').children[0];
  expect(width * 2).toBeLessThanOrEqual(844 - 400);
  expect(width * 2).toBeGreaterThan(400);
});

it('lo que explica algo va en una hoja, y lo que avisa o acompaña a unas letras grandes, no', () => {
  const { hud } = table();
  const long = 'Las plantas despiertas dejan savia al morir: elige una mejora con Q';
  const onLeaf = (...news: [string, number?, string?]): boolean => {
    hud.banner(...news);
    return at('#banner').classList.contains('tip');
  };
  expect([onLeaf(long), onLeaf('¡Maíz despierta!'), onLeaf(long, 3, 'Volcán')]).toEqual([true, false, false]);
});

it('los pétalos salen de su flor, se van cada uno por su lado y no queda ninguno', () => {
  const from = new Fake();
  const { bits } = SCREEN_CARDS.pick;
  scatter(from as unknown as HTMLElement, bits);
  const all = [...body.children];
  expect(all).toHaveLength(bits.many);
  const places = all.map(({ style }) => [parseFloat(String(style.left)), parseFloat(String(style.top))]);
  expect(places.every(([x, y]) => x >= 100 && x <= 140 && y >= 50 && y <= 60)).toBe(true);
  // Up at first, and then down to where they fall.
  const ways = all.map(({ animated: [frames] }) =>
    frames.slice(1).map(({ transform }) => {
      const [, x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px/.exec(String(transform))!.map(Number);
      return { x, y };
    }),
  );
  expect(new Set(ways.map(([, last]) => last.x)).size).toBe(bits.many);
  expect(ways.every(([up, last]) => up.y < 0 && Math.abs(last.x) <= bits.wide && last.y === bits.down)).toBe(true);
  const looks = new Set(all.map(({ className, style }) => `${className} ${String(style.background)}`));
  expect(looks).toEqual(new Set(bits.colors.map((color) => `bit ${color}`)));
  for (const { ends } of all) ends[0]();
  expect(body.children).toEqual([]);
  // The next ones do not repeat the same shower.
  scatter(from as unknown as HTMLElement, bits);
  expect(parseFloat(String(body.children[0].style.left))).not.toBe(places[0][0]);
  body.replaceChildren();
  calm = true;
  scatter(from as unknown as HTMLElement, bits);
  expect(body.children).toEqual([]);
});
