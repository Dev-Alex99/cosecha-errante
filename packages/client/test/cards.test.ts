import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Cards, type Card, type Hand } from '../src/cards.ts';
import { Biome } from '@ce/shared';
import { Bloom } from '../src/growth/bloom.ts';
import { ROAD_CARDS } from '../src/entities/gifts.ts';
import { peopled } from '../src/growth/journey.ts';
import type { Icons } from '../src/icons.ts';

const heard = vi.hoisted((): string[] => []);
vi.mock('../src/sound/audio.ts', () => ({ play: (cue: string) => void heard.push(cue) }));

class Pixels {
  readonly data: Uint8ClampedArray;
  constructor(width: number, height: number) {
    this.data = new Uint8ClampedArray(4 * width * height);
  }
}
/** As much of an element as the cards touch. */
class Fake {
  hidden = false;
  tabIndex = 0;
  textContent = '';
  className = '';
  ariaLabel = '';
  role = '';
  dataset: Record<string, string> = {};
  children: Fake[] = [];
  onclick?: () => void;
  onmousedown?: (e: Event) => void;
  classList = { add: (name: string) => void (this.className += ` ${name}`) };
  private parent: Fake | null = null;
  append(...more: (Fake | string)[]): void {
    for (const one of more) {
      if (typeof one === 'string') this.textContent += one;
      else {
        this.children.push(one);
        one.parent = this;
      }
    }
  }
  remove(): void {
    this.parent!.children.splice(this.parent!.children.indexOf(this), 1);
  }
  insertBefore(one: Fake, next: Fake): void {
    this.children.splice(this.children.indexOf(next), 0, one);
  }
  replaceChildren(...now: Fake[]): void {
    this.children = now;
  }
  width = 0;
  height = 0;
  style = { setProperty() {} };
  /** What has been painted on it. */
  drawn: Uint8ClampedArray[] = [];
  getContext(): object {
    return { putImageData: ({ data }: { data: Uint8ClampedArray }) => void this.drawn.push(data.slice()) };
  }
  animate(): void {}
  getBoundingClientRect(): object {
    return { left: 0, top: 0, width: 20, height: 20 };
  }
}

let page: EventTarget, box: Fake;
beforeEach(() => {
  vi.useFakeTimers();
  heard.length = 0;
  page = new EventTarget();
  box = new Fake();
  box.hidden = true;
  const row = new Fake();
  const document = {
    querySelector: (sel: string) => (sel === '#cards' ? box : row),
    createElement: () => new Fake(),
    body: new Fake(),
  };
  vi.stubGlobal('document', document);
  vi.stubGlobal('ImageData', Pixels);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const card = (id: number): Card<number> => ({ id, icon: 'sap.drop', name: `${id}`, text: '' });
/** Of only one thing to choose, which is what there almost always is. */
const hand = (cards: readonly Card<number>[], key = 'own'): Hand<number> => ({ key, title: `Para ${key}`, cards });
function table(listens = true, hasMap = true) {
  const painted: unknown[] = [];
  const taken: number[] = [];
  let changes = 0;
  const cards = new Cards<number>({
    icons: { paint: (_: unknown, clip: string) => painted.push(clip) } as unknown as Icons,
    listens: () => listens,
    peoples: () => (hasMap ? peopled : undefined),
    nameOf: (id) => `Pastor ${id}`,
    onTake: (id) => void taken.push(id),
    onChange: () => {
      changes++;
    },
  });
  const press = (code: string, repeat = false): void => {
    page.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code, repeat }));
  };
  /** How many times it has said that it takes another place since the last time. */
  const moved = (): number => [changes, (changes = 0)][0];
  return { cards, taken, press, moved, painted };
}

it('la tecla que las abre no las cierra por seguir pulsada', () => {
  const { cards, press } = table();
  cards.offer([hand([card(7)])]);
  press('KeyQ');
  for (let i = 0; i < 3; i++) press('KeyQ', true);
  expect(box.hidden).toBe(false);
  press('KeyQ');
  expect(box.hidden).toBe(true);
  expect(heard).not.toContain('denied');
  // Without any, it stays closed, and says so.
  cards.offer([]);
  press('KeyQ');
  expect(box.hidden).toBe(true);
  expect(heard).toContain('denied');
});

it('lo que da y lo que quita van aparte, cada uno con su signo: nadie necesita los colores', () => {
  const { cards, press } = table();
  cards.offer([
    hand([
      { ...card(7), text: 'Quema más', loses: 'Hiere menos' },
      { ...card(8), text: 'Solo da', only: '(taller: solo una)' },
    ]),
  ]);
  press('KeyQ');
  /** Everything that is written there, in its order. */
  const read = ({ children, textContent }: Fake): string => children.map(read).join('') + textContent;
  const [both, one] = box.children.map(read);
  expect(both).toContain('+Quema más');
  expect(both).toContain('−Hiere menos');
  expect(both).not.toContain('taller');
  expect(one).toContain('Solo da');
  // Next to its name, that whoever takes it gets no more of those.
  expect(one).toContain('(taller: solo una)');
  expect(one).not.toMatch(/[+−]/);
  // In a small window, next to the title, which then has to say which one it is.
  expect(box.dataset.only).toBe(` · ${card(8).name} (taller: solo una)`);
  press('KeyQ');
  cards.offer([hand([card(7)])]);
  press('KeyQ');
  expect(box.dataset.only).toBe('');
});

it('con el ratón se elige la que se pulsa, y ninguna se queda con el foco', () => {
  const { cards, taken, press } = table();
  cards.offer([hand([card(7), card(8)])]);
  press('KeyQ');
  const down = new Event('mousedown', { cancelable: true });
  box.children[1].onmousedown!(down);
  expect(down.defaultPrevented).toBe(true);
  box.children[1].onclick!();
  expect([taken, box.hidden]).toEqual([[8], true]);
  // The key of that crop is free.
  expect(cards.choose(1)).toBe(false);
});

it('avisa de que ocupa otro sitio al abrirse, al cambiar lo que dice y al cerrarse', () => {
  const { cards, press, moved } = table();
  cards.offer([hand([card(7), card(8)])]);
  moved();
  press('KeyQ');
  expect(moved()).toBe(1);
  cards.offer([hand([card(8)])]);
  expect(moved()).toBe(1);
  expect(box.children.map(({ hidden }) => hidden)).toEqual([false, true, true]);
  press('Escape');
  expect(moved()).toBe(1);
});

it('sus flores salen al abrirse, y se va diciendo lo que decía', () => {
  const { cards, press } = table();
  cards.adorn((i) => new Bloom(i));
  cards.offer([hand([card(7), card(8)])]);
  const flowers = box.children.map(({ children }) => children.at(-2)!.children);
  const painted = (): number => flowers.flat().reduce((sum, { drawn }) => sum + drawn.length, 0);
  const before = painted();
  press('KeyQ');
  expect(painted()).toBeGreaterThan(before);
  cards.offer([]);
  expect(box.hidden).toBe(true);
  expect(box.children.map(({ hidden, children }) => [hidden, children[2].textContent]).slice(0, 2)).toEqual([
    [false, '7'],
    [false, '8'],
  ]);
});

it('si las flores llegan con las cartas abiertas, salen en ese momento, y hasta entonces se elige igual', () => {
  const { cards, taken, press } = table();
  cards.offer([hand([card(7), card(8)])]);
  press('KeyQ');
  press('KeyQ');
  // Closed, they wait for it to open.
  cards.adorn((i) => new Bloom(i));
  const drawnIn = (): number =>
    box.children.flatMap(({ children }) => children.at(-2)!.children.flatMap(({ drawn }) => drawn)).length;
  expect(drawnIn()).toBe(0);
  for (const { children } of box.children) children.splice(-2, 1);
  press('KeyQ');
  const before = box.children.map(({ children }) => children.length);
  cards.adorn((i) => new Bloom(i));
  expect(box.children.map(({ children }) => children.length)).toEqual(before.map((n) => n + 1));
  const flower = box.children[0].children.at(-2)!;
  expect(flower.children.flatMap(({ drawn }) => drawn).length).toBeGreaterThan(0);
  box.children[1].onclick!();
  expect(taken).toEqual([8]);
});

it('detrás de cada tierra sale su paisaje, que se va al pasar a otras cartas, y sin él se elige igual', () => {
  const roads = hand(
    [Biome.Volcano, Biome.Ice].map((id) => ({ ...card(id), land: { id, behind: ROAD_CARDS[id] } })),
    'road',
  );
  const landsIn = (): Fake[] =>
    box.children.flatMap(({ children }) => children.filter((one) => one.width > 0 && one.className.includes('land')));
  const { cards, press } = table();
  cards.offer([roads, hand([card(7)])]);
  press('KeyQ');
  expect(box.dataset.hand).toBe('road');
  const [one, other] = landsIn();
  expect(one.drawn.at(-1)).not.toEqual(other.drawn.at(-1));
  // Somebody else says something: they do not come up again.
  cards.offer([roads, hand([card(7)])]);
  expect(landsIn()).toEqual([one, other]);
  press('KeyQ');
  expect(landsIn()).toEqual([]);

  box = Object.assign(new Fake(), { hidden: true });
  const { cards: early, press: key, taken } = table(true, false);
  early.offer([roads]);
  key('KeyQ');
  expect(landsIn()).toEqual([]);
  box.children[1].onclick!();
  expect(taken).toEqual([Biome.Ice]);
});

it('la tecla que elige no hace nada más durante un momento, y las otras sí', () => {
  const { cards, taken, press } = table();
  cards.offer([hand([card(7), card(8)])]);
  expect(cards.choose(1)).toBe(false);
  press('KeyQ');
  expect(cards.choose(1)).toBe(true);
  vi.advanceTimersByTime(300);
  expect([cards.choose(1), cards.choose(0)]).toEqual([true, false]);
  vi.advanceTimersByTime(700);
  expect(cards.choose(1)).toBe(false);
  expect(taken).toEqual([8]);
});

it('cada una dice su nombre, qué cambia y enseña su dibujo', () => {
  const { cards, painted, press } = table();
  cards.offer([hand([{ id: 7, icon: 'upgrade.longEmber', name: 'Brasa larga', text: 'Quema más' }])]);
  press('KeyQ');
  const said = box.children[0].children.map(({ textContent }) => textContent);
  // The last one is who has asked for it.
  expect(said).toEqual(['1', '', 'Brasa larga', 'Quema más', '']);
  expect(painted).toEqual(['upgrade.longEmber']);
});

it('aparta lo que se puede callar donde no cabe', () => {
  const { cards, press } = table();
  const land = { id: 7, icon: 'upgrade.longEmber', name: 'Volcán' } as const;
  cards.offer([hand([{ ...land, text: 'Deprisa: no esperan. Jefe: uno', aside: ': no esperan' }])]);
  press('KeyQ');
  const parts = (): unknown[] =>
    box.children[0].children[3].children.map((part) => (part instanceof Fake ? { extra: part.textContent } : part));
  expect(parts()).toEqual(['Deprisa', { extra: ': no esperan' }, '. Jefe: uno']);
});

it('solo las abre su tecla, y ninguna mientras no se juega', () => {
  for (const [listens, code] of [
    [true, 'KeyW'],
    [false, 'KeyQ'],
  ] as const) {
    const { cards, press } = table(listens);
    cards.offer([hand([card(7)])]);
    press(code);
    expect([code, box.hidden]).toEqual([code, true]);
    page = new EventTarget();
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  }
});

it('de lo que se elige entre todos, cada carta dice quién la pide', () => {
  const { cards, taken, press } = table();
  const votes = (): string[][] =>
    box.children.map(({ children }) => children.at(-1)!.children.map(({ dataset }) => dataset.mark));
  cards.offer([
    hand([
      { ...card(4), votes: [0, 3] },
      { ...card(5), votes: [] },
    ]),
  ]);
  press('KeyQ');
  expect(votes().slice(0, 2)).toEqual([['0', '3'], []]);
  // Said too to whoever does not see the marks.
  expect(box.children[0].children.at(-1)!.children.map(({ role, ariaLabel }) => [role, ariaLabel])).toEqual([
    ['img', 'La pide Pastor 0'],
    ['img', 'La pide Pastor 3'],
  ]);
  expect(cards.open).toBe(true);
  expect(cards.choose(1)).toBe(true);
  expect([taken, cards.open]).toEqual([[5], false]);
  // Those of only one say nothing of the others.
  cards.offer([hand([card(7), card(8)])]);
  press('KeyQ');
  expect(votes().slice(0, 2)).toEqual([[], []]);
});

describe('cuando hay dos cosas que elegir', () => {
  const both = [hand([card(1), card(2)], 'shell'), hand([card(7), card(8)])];

  it('la misma tecla abre una, luego la otra y luego las cierra, y siempre se sabe para cuál es', () => {
    const { cards, press } = table();
    cards.offer(both);
    const steps = Array.from({ length: 4 }, () => {
      const now = [box.hidden ? null : box.ariaLabel, cards.next];
      press('KeyQ');
      return now;
    });
    expect(steps).toEqual([
      [null, 'shell'],
      ['Para shell', 'own'],
      ['Para own', 'own'],
      [null, 'shell'],
    ]);
    expect(box.children[0].children[2].textContent).toBe('1');
  });

  it('mientras el equipo elige se puede tomar la propia', () => {
    const { cards, taken, press } = table();
    cards.offer(both);
    press('KeyQ');
    press('KeyQ');
    cards.choose(1);
    expect(taken).toEqual([8]);
  });

  it('lo que llega no quita el sitio a lo que alguien está a punto de pulsar', () => {
    const { cards, taken, press } = table();
    cards.offer([both[1]]);
    press('KeyQ');
    // It dawns with those of this player open.
    cards.offer(both);
    expect([box.hidden, box.ariaLabel]).toEqual([false, 'Para own']);
    cards.choose(0);
    expect(taken).toEqual([7]);
  });

  it('si se decide lo que está abierto, se cierran en vez de enseñar otra cosa', () => {
    const { cards, taken, press } = table();
    cards.offer(both);
    press('KeyQ');
    cards.offer([both[1]]);
    expect(box.hidden).toBe(true);
    expect(cards.choose(0)).toBe(false);
    expect(taken).toEqual([]);
    press('KeyQ');
    expect(box.ariaLabel).toBe('Para own');
  });
});
