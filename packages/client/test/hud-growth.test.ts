import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { BEAST, Crop, EnemyKind, Leg, Phase, World, decodeSnapshot, encodeSnapshot, storeOf } from '@ce/shared';
import { offerText } from '../src/alerts.ts';
import { SCREEN_CARDS } from '../src/entities/screen.ts';
import { scatter } from '../src/growth/bits.ts';
import { growAll } from '../src/growth/living.ts';
import { nameWith, unname } from '../src/input.ts';
import { Title } from '../src/growth/title.ts';
import type { Standing } from '../src/upgrades.ts';
import { Fake } from './fake.ts';
import { hudOn } from './interface.ts';
import './all-cards.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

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
  vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout });
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '2px' }));
});
afterEach(() => {
  // What was still growing would go on in the next one.
  growAll(9);
  growAll(9);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** `letters`: whether the large ones have arrived. */
function table(letters = true) {
  const hud = hudOn();
  if (letters) hud.says.title = new Title(at('#title') as unknown as HTMLElement);
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.enemies = [];
  const see = (change: () => void = () => {}, crop: number = Crop.Corn): void => {
    change();
    hud.update(decodeSnapshot(encodeSnapshot(w)), 0, crop, '', false, w.shell().barn, {
      stretch: w.stretch,
      lands: [],
      village: w.village,
      iced: w.iced,
      seeds: w.seeds,
    });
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

it('dice en qué etapa se está, y la flor de cada una se abre al acabarla', () => {
  const { w, see } = table();
  const buds = (): Fake[] => at('#stages').children.filter(({ tag }) => tag === 'b');
  const open = (): number => buds().filter((bud) => seen(flowerOf(bud)) > 0).length;
  const marked = (): number => at('#stages').animated.length;
  expect([at('#stages span').textContent, open(), marked()]).toEqual(['Etapa 1 de 3', 0, 0]);
  see(() => (w.stretch = 1));
  expect([at('#stages span').textContent, open(), marked()]).toEqual(['Etapa 2 de 3', 1, 1]);
  expect(buds().map(({ classList }) => classList.contains('on'))).toEqual([false, true, false]);
  see();
  expect(marked()).toBe(1);
  see(() => Object.assign(w, { stretch: 2, leg: Leg.LastNight, phase: Phase.Won }));
  expect([open(), marked()]).toEqual([3, 2]);
  // Another game: nothing has been won.
  see(() => Object.assign(w, { stretch: 0, leg: Leg.Road, phase: Phase.Playing }));
  expect([at('#stages span').textContent, open(), marked()]).toEqual(['Etapa 1 de 3', 0, 2]);
});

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
    expect(cut(sap)).toBeCloseTo(whole + (88 / 90) * 50, 0);
    expect(bar.attributes.get('aria-valuenow')).toBe('50');
    // From where it was to where it is, and in the end it is no longer seen.
    const [, right, left] = /inset\(0 ([\d.]+)% 0 ([\d.]+)%\)/.exec(String(lost.style.clipPath))!.map(Number);
    expect([right, 100 - left]).toEqual([whole, cut(sap)]);
    expect(lost.animated.map((frames) => frames.map(({ opacity }) => opacity))).toEqual([[1, 1, 0]]);
    // Nothing of it is seen when there is nothing left, and what is seen of a little is as little.
    see(() => (w[what] = all * 0.05));
    expect(100 - cut(sap)).toBeCloseTo(5, 0);
    see(() => (w[what] = 0));
    expect(cut(sap)).toBe(100);
    lost.animated.length = 1;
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
  const said = [45, 1, 7, 100].map((hp) => (after(hp), at('.bar.me').attributes.get('aria-valuenow')));
  expect(said).toEqual(['45', '1', '7', '100']);
  // Those that go are the last ones, so that what is left is always in the same place.
  after(30);
  expect(leaves.map(({ classList }) => classList.contains('off')).lastIndexOf(false)).toBe(2);
});

it('con cualquier golpe cae algo a la vista y la última hoja se marchita, sin que lo poco parezca nada', () => {
  const { me, see } = table();
  const leaves = at('.bar.me i').children.filter(({ tag }) => tag === 'b');
  const dry = (): number[] => leaves.flatMap(({ classList }, i) => (classList.contains('dry') ? [i] : []));
  // Whoever comes in has not been hit.
  expect([dry(), body.children.length]).toEqual([[], 0]);
  // From the weakest blow of all to the last point of life.
  const hits = [97, 92, 90, 35, 1].map((hp) => {
    body.replaceChildren();
    see(() => (me.hp = hp));
    return [hp, dry(), body.children.length];
  });
  const { many } = SCREEN_CARDS.hurt.bits;
  expect(hits).toEqual([
    [97, [9], many],
    [92, [9], many],
    [90, [], many],
    [35, [3], many],
    [1, [0], many],
  ]);
  expect(leaves[0].classList.contains('off')).toBe(false);
  // To get better is not a blow.
  body.replaceChildren();
  see(() => (me.hp = 60));
  expect(body.children).toEqual([]);
});

it('al empezar otra partida no se dice nada de la anterior, ni cae nada de lo que ha cambiado', () => {
  const { hud, w, see } = table();
  see(() => Object.assign(w, { food: BEAST.contentUntil - 20, content: false }));
  hud.banner('Vienen por el calor de la bestia', 3, 'Noche 2');
  hud.begin();
  hud.says.wait(false);
  expect(at('#banner').classList.contains('show')).toBe(false);
  expect(at('#title').classList.contains('show')).toBe(false);
  see(() => Object.assign(w, { food: BEAST.foodMax, content: true }));
  expect(body.children).toEqual([]);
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

it('antes de que nadie diga qué cultivos lleva la bestia, ya están en su sitio los de siempre', () => {
  hudOn();
  expect(at('#slots').children.map(({ className }) => className)).toEqual(['slot', 'slot', 'slot']);
});

it('hay un sitio para cada cultivo que lleva la bestia, con su tecla, y al que se queda en casa no le pasa nada', () => {
  const { hud, w, see } = table();
  const slots = (): Fake[] => at('#slots').children;
  const atHome = slots()[Crop.Chili];
  const said = (tag: string): string[] => slots().map((one) => one.children.find((el) => el.tag === tag)!.textContent);
  expect(said('small')).toEqual(['1 · Ráfaga', '2 · Llamarada', '3 · Bomba']);
  see(() => Object.assign(w, { seeds: [Crop.Pumpkin, Crop.Corn], stock: storeOf(6, 3, 1) }), Crop.Corn);
  expect([said('small'), said('b')]).toEqual([
    ['1 · Bomba', '2 · Ráfaga'],
    ['1', '6'],
  ]);
  // Somebody takes a gamepad, where no crop has a button of its own, and lets go of it.
  const names = () => 'R1';
  onTestFinished(() => unname(names));
  nameWith(names);
  expect(said('small')).toEqual(['Bomba', 'Ráfaga']);
  unname(names);
  expect(said('small')).toEqual(['1 · Bomba', '2 · Ráfaga']);
  expect(slots().map((slot) => [slot.classList.contains('on'), seen(flowerOf(slot)) > 0])).toEqual([
    [false, false],
    [true, true],
  ]);
  const marked = (): number[] => slots().map(({ animated }) => animated.length);
  expect(marked()).toEqual([0, 0]);
  see(() => (w.stock = storeOf(6, 4, 2)));
  expect(marked()).toEqual([1, 0]);
  hud.hand('choose', Crop.Chili);
  hud.hand('choose', Crop.Corn);
  expect(marked()).toEqual([1, 1]);
  expect(atHome.animated).toEqual([]);
  see(() => (w.stock = [0, 4, 2]));
  expect(slots().map(({ classList }) => classList.contains('none'))).toEqual([false, true]);
  see(() => (w.stock = [1, 4, 2]));
  expect(slots().map(({ classList }) => classList.contains('none'))).toEqual([false, false]);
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

it('con un jefe, la última noche se recorre quitándole vida, y si se cura, retrocede', () => {
  const { w, see } = table();
  const walked = at('#route i');
  see(() => Object.assign(w, { leg: Leg.LastNight, night: true }));
  const queen = w.spawnEnemy(EnemyKind.NestQueen, 0, 0)!;
  const lost = (part: number): number => {
    see(() => (queen.hp = queen.maxHp * (1 - part)));
    return Math.round(cut(walked));
  };
  expect([lost(0), lost(0.75), lost(0.5)]).toEqual([100, 25, 50]);
  // Almost beaten is not beaten.
  expect(see(() => (queen.hp = 0.01)) ?? cut(walked)).toBeGreaterThan(0);
  expect(at('#clock').textContent).toBe('Última noche · amanece cuando caiga la Reina');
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
  see(() => (w.stock = storeOf(0, 0, 1)));
  expect(row.painted.length).toBeGreaterThan(length);
});

it('el consejo del nido espera a que se vaya lo que se dice en letras grandes, y lo que se puede hacer, no', () => {
  const { hud, w } = table();
  const says = (hint: string): string | null => {
    hud.update(decodeSnapshot(encodeSnapshot(w)), 0, Crop.Corn, hint, false, 10);
    return at('#hint').textContent;
  };
  const tip = 'Nido: ábrelo con calabaza';
  hud.banner('La bestia sigue en pie', 3, 'Día 3');
  expect([says(tip), says('E · Plantar maíz')]).toEqual(['', 'E · Plantar maíz']);
  vi.advanceTimersByTime(3000);
  expect(says(tip)).toBe(tip);
});

it('la noche se dice en letras que crecen, y quien escucha la página la oye en el mismo aviso', () => {
  const { hud } = table();
  const [title, banner] = [at('#title'), at('#banner')];
  hud.banner('Vienen por el calor de la bestia', 3, 'Noche 2');
  expect(banner.children[0].textContent).toBe('Noche 2. ');
  // Little by little, and not at once.
  expect(title.children[0].painted).toEqual([]);
  expect([title.classList.contains('show'), banner.classList.contains('under')]).toEqual([true, true]);
  const [letters] = title.children;
  // In a window 720 px high, with 2 px for each of its own.
  expect(letters.height).toBeGreaterThan(30);
  expect(letters.width).toBeLessThanOrEqual((1280 * 0.62) / 2 + 1);
  expect(seen(letters)).toBeGreaterThan(200);
  // The same word does not start from nothing in a window of the same size.
  hud.says.fit();
  expect(title.children[0]).toBe(letters);
  // What comes next has no word: the letters go back.
  hud.banner('¡Nido abierto!');
  vi.advanceTimersByTime(2400 + 400);
  expect(banner.children).toEqual([]);
  expect([title.classList.contains('show'), banner.classList.contains('under')]).toEqual([false, false]);
  expect(seen(letters)).toBe(0);
  // On another night it grows again, and when its time is over it goes by itself.
  hud.banner('Vienen por el calor de la bestia', 3, 'Noche 2');
  vi.advanceTimersByTime(400);
  expect(title.children[0]).not.toBe(letters);
  vi.advanceTimersByTime(2900);
  // Another word takes its place, and has all of its own time.
  const night = title.children[0];
  hud.banner('Un nuevo día', 3, '¡Amanece!');
  vi.advanceTimersByTime(400);
  expect(title.children[0]).not.toBe(night);
  vi.advanceTimersByTime(2900);
  expect(title.classList.contains('show')).toBe(true);
  vi.advanceTimersByTime(200);
  expect([title, banner].map(({ classList }) => classList.contains('show'))).toEqual([false, false]);
  // While it fades, a window of another size does not change its letters.
  hud.says.fit();
  expect(banner.classList.contains('under')).toBe(true);
});

it('donde no caben las letras grandes, la palabra la dice el aviso, y al cambiar la ventana se rehacen', () => {
  const { hud } = table();
  const [title, banner] = [at('#title'), at('#banner')];
  const grown = (): boolean[] => [title.classList.contains('show'), banner.classList.contains('under')];
  vi.stubGlobal('innerWidth', 390);
  hud.banner('Un nuevo día', 3, '¡Amanece!');
  expect([grown(), banner.children[0].textContent]).toEqual([[false, false], '¡Amanece! ']);
  const widths = [1280, 700].map((width) => {
    vi.stubGlobal('innerWidth', width);
    hud.says.fit();
    expect(grown()).toEqual([true, true]);
    return title.children[0].width;
  });
  expect(widths[1]).toBeLessThan(widths[0]);
  vi.stubGlobal('innerWidth', 410);
  hud.says.fit();
  expect(grown()).toEqual([false, false]);
});

it('si las letras grandes no han llegado, el aviso lo dice todo, y crecen con el siguiente', () => {
  const { hud } = table(false);
  const [title, banner] = [at('#title'), at('#banner')];
  const grown = (): boolean[] => [title.classList.contains('show'), banner.classList.contains('under')];
  hud.banner('Vienen por el calor de la bestia', 3, 'Noche 2');
  hud.says.fit();
  expect([grown(), banner.children[0].textContent]).toEqual([[false, false], 'Noche 2. ']);
  expect(banner.classList.contains('show')).toBe(true);
  hud.says.title = new Title(title as unknown as HTMLElement);
  hud.banner('Un nuevo día', 3, '¡Amanece!');
  vi.advanceTimersByTime(2400 + 400);
  expect(grown()).toEqual([true, true]);
  hud.begin();
  hud.says.wait(false);
});

it('si las letras no se pueden dibujar, el aviso se da igual y el fallo se dice', () => {
  const { hud } = table();
  const reported = vi.fn<(error: unknown) => void>();
  vi.stubGlobal('reportError', reported);
  vi.stubGlobal('getComputedStyle', () => {
    throw new Error('no styles');
  });
  hud.banner('Vienen por el calor de la bestia', 3, 'Noche 2');
  expect([at('#title'), at('#banner')].map(({ classList }) => classList.contains('show'))).toEqual([false, true]);
  expect(reported).toHaveBeenCalledOnce();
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
    hud.says.begin();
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

it('la savia que sueltan las plantas al amanecer no tapa lo que se dice con letras grandes: la esquina ya la cuenta', () => {
  const { hud } = table();
  const says = (): string => at('#banner').textContent;
  const sap = (standing: Partial<Standing>): void => hud.sap({ sap: 0, waiting: 0, taken: [], offer: [], ...standing });
  sap({});
  hud.banner('La Reina huye sin un cuerno. El paso se abre', 3.5, '¡Amanece!');
  sap({ sap: 1 });
  sap({ sap: 2, waiting: 1 });
  expect(says()).toBe('¡Amanece! La Reina huye sin un cuerno. El paso se abre');
  expect(at('#sap').classList.contains('waits')).toBe(true);
  // Once that has gone.
  hud.banner('', 0);
  vi.advanceTimersByTime(400);
  sap({ sap: 5, waiting: 2 });
  expect(says()).toBe(offerText(false));
});

it.each([90, 0])('con %i ticks de llanto, su barra es de agua o no, y avisa igual si queda poco', (tearful) => {
  const { w, see } = table();
  see(() => Object.assign(w, { food: 5, tearful }));
  expect(['cries', 'low'].map((name) => at('.bar.food').classList.contains(name))).toEqual([tearful > 0, true]);
});
