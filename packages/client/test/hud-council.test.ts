import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  BARN,
  BIOMES,
  Boon,
  Building,
  Crop,
  Deed,
  EnemyKind,
  Leg,
  MOUTH,
  RUINS,
  Upgrade,
  World,
  decodeSnapshot,
  encodeSnapshot,
  runState,
  sec,
  storeOf,
} from '@ce/shared';
import { waitingFor } from '../src/choices.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { feedingText } from '../src/feeding.ts';
import { tellRoad } from '../src/hands.ts';
import { hudOn } from './interface.ts';
import './all-cards.ts';

const heard = vi.hoisted((): string[] => []);
vi.mock('../src/sound/audio.ts', () => ({ play: (cue: string) => void heard.push(cue) }));

/** As much of an element as this touches. */
class Fake {
  hidden = false;
  textContent = '';
  children: Fake[] = [];
  dataset = {};
  /** Once when it is made, and once more for each thing painted on it later. */
  painted = 0;
  style = { setProperty() {} };
  readonly classes = new Set<string>();
  classList = {
    add: (name: string) => this.classes.add(name),
    remove: (name: string) => void this.classes.delete(name),
    toggle: (name: string, on: boolean) => (on ? this.classes.add(name) : this.classes.delete(name)),
    contains: (name: string) => this.classes.has(name),
  };
  append(...more: Fake[]): void {
    this.children.push(...more);
  }
  prepend(): void {}
  replaceChildren(...now: Fake[]): void {
    this.children = now;
  }
  setAttribute(): void {}
  animate(): void {}
  toDataURL(): string {
    return '';
  }
  getBoundingClientRect(): object {
    return { left: 0, top: 0, right: 10, bottom: 10 };
  }
  getContext(): object {
    return { clearRect() {}, drawImage() {}, putImageData: () => (this.painted += 1) };
  }
}

class Pixels {
  readonly data: Uint8ClampedArray;
  constructor(width: number, height: number) {
    this.data = new Uint8ClampedArray(4 * width * height);
  }
}

let page: Map<string, Fake>;
const at = (sel: string): Fake => page.get(sel) ?? page.set(sel, new Fake()).get(sel)!;
beforeEach(() => {
  page = new Map();
  heard.length = 0;
  const document = { querySelector: at, createElement: () => new Fake(), documentElement: new Fake() };
  vi.stubGlobal('document', document);
  vi.stubGlobal('ImageData', Pixels);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
/** What is being said goes, and there is room for the next. */
function unsay(hud: ReturnType<typeof hudOn>, text: string): void {
  hud.unsay(text);
  vi.advanceTimersByTime(400);
}

function table() {
  const hud = hudOn();
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  /** `next`: what the key is for, if it is not for what the corner says. */
  const see = (next?: string): void => {
    const { council, crossroads } = waitingFor(runState(w, 0), 0, null, true);
    const key = next ?? (council ? 'shell' : crossroads ? 'road' : null);
    hud.agree(council, tellRoad(crossroads, key === 'road'), key);
    hud.update(decodeSnapshot(encodeSnapshot(w)), 0, Crop.Corn, '', false, w.shell().barn);
  };
  return { hud, w, see };
}

it('mientras el equipo elige para el caparazón, llama una vez y dice cuánto queda', () => {
  const { w, see } = table();
  const line = (): [boolean, string, boolean] => {
    const { hidden, textContent, classes } = at('#council');
    return [hidden, textContent, classes.has('waits')];
  };
  see();
  expect(line()).toEqual([true, '', false]);
  heard.length = 0;
  w.choice = [Boon.DeepBarn, Boon.Well];
  see();
  see();
  expect(line()).toEqual([false, 'Q · Mejora el caparazón · 25 s', true]);
  expect(heard.filter((cue) => cue === 'offer')).toHaveLength(1);
  w.players.get(0)!.vote = Boon.Well;
  see();
  expect(line()).toEqual([false, 'Q · Pides pozo · 25 s', false]);
  w.choice = [];
  see();
  expect(line()).toEqual([true, '', false]);
});

it('en el pueblo con mirador llama para decir adónde va la bestia, después de elegir para el caparazón', () => {
  const { w, see } = table();
  const line = (): [string, boolean] => [at('#council').textContent, at('#council').classes.has('waits')];
  w.addPlayer(1);
  w.leg = Leg.Village;
  w.village = { ...RUINS, works: { [Building.Lookout]: { level: 1, given: [], relic: false } } };
  w.choice = [Boon.DeepBarn, Boon.Well];
  const [next, other] = runState(w, 0).roads;
  see();
  expect(line()).toEqual(['Q · Mejora el caparazón · 25 s', true]);
  heard.length = 0;
  // Once they have said it for the shell, the land is what they still have to say, though the rest have not.
  w.players.get(0)!.vote = Boon.Well;
  see();
  expect(line()).toEqual(['Elige adónde va la bestia', true]);
  see('road');
  expect(line()).toEqual(['Q · Elige adónde va la bestia', true]);
  w.pointTo(0, other);
  see();
  expect(line()).toEqual(['Q · Pides pozo · 25 s', false]);
  w.pointTo(0, next);
  w.players.get(0)!.road = null;
  w.choice = [];
  heard.length = 0;
  see();
  see();
  expect(line()).toEqual(['Q · Elige adónde va la bestia', true]);
  expect(heard.filter((cue) => cue === 'offer')).toHaveLength(1);
  w.pointTo(0, other);
  see();
  expect(line()).toEqual([`Q · Próxima tierra: ${BIOMES[other].name}`, false]);
  see('own');
  expect(line()).toEqual([`Próxima tierra: ${BIOMES[other].name}`, false]);
  // The other one wants the first: with one for each, what was next.
  w.pointTo(1, next);
  see();
  expect(line()).toEqual([`Q · Pides ${BIOMES[other].name} · Próxima tierra: ${BIOMES[next].name}`, false]);
  w.leg = Leg.Road;
  see();
  expect(at('#council').hidden).toBe(true);
  // It calls when there is something to say, not when there is no longer.
  expect(heard.filter((cue) => cue === 'offer')).toHaveLength(1);
});

it('los huecos que gana el almacén salen en otra fila, y otra partida empieza con los de siempre', () => {
  const { w, see } = table();
  const rows = (): Fake[] => at('#beads').children;
  see();
  expect(rows()).toHaveLength(1);
  expect(rows()[0].painted).toBe(1 + BARN);
  w.boons = [Boon.DeepBarn];
  see();
  expect(rows().map(({ painted }) => painted)).toEqual([1 + BARN, 1 + 2]);
  w.stock[Crop.Corn] = 12;
  see();
  expect(rows()[1].painted).toBe(1 + 2 + 2);
  w.boons = [];
  see();
  expect(rows()).toHaveLength(1);
});

it('con el almacén lleno dice que lo que dejó un jefe espera, y nada más en cuanto cabe', () => {
  const { w, see } = table();
  const waits = (): boolean => at('#store').textContent.endsWith('espera en el suelo');
  w.pickups = [{ id: 900, crop: Crop.Corn, x: 50, y: 0, lives: [900], stays: true }];
  w.stock = storeOf(BARN, 0, 0);
  see();
  expect(waits()).toBe(true);
  w.stock[Crop.Corn]--;
  see();
  expect(waits()).toBe(false);
  w.pickups = [];
  w.stock[Crop.Corn]++;
  see();
  expect(waits()).toBe(false);
});

it('dice por su nombre quién da ya de comer a la bestia, si no hay nada más urgente, y otra vez en otra partida', () => {
  const { hud, w, see } = table();
  const me = w.players.get(0)!,
    other = w.addPlayer(1);
  hud.team(
    ['Yo', 'Alba'].map((name, id) => ({ id, name, online: true })),
    0,
  );
  w.stock = storeOf(5, 0, 0);
  const says = (): string => {
    w.tick += 2;
    see();
    return at('#banner').classes.has('show') ? at('#banner').textContent : '';
  };
  /** This player comes to the mouth when the other already feeds it. */
  const meet = (): string => {
    Object.assign(me.mover, { x: 0, y: 0 });
    w.begin(other, Deed.Feed, Crop.Corn);
    says();
    Object.assign(me.mover, { x: MOUTH.x, y: MOUTH.y });
    return says();
  };
  hud.banner('¡Maíz despierta!');
  expect(meet()).toBe('¡Maíz despierta!');
  unsay(hud, '¡Maíz despierta!');
  expect(says()).toBe(feedingText('Alba'));
  // It has already been said: once it goes away, it does not come back while they are still there.
  unsay(hud, feedingText('Alba'));
  expect(says()).toBe('');
  hud.begin();
  hud.says.wait(false);
  expect(meet()).toBe(feedingText('Alba'));
});

it('lo que hay que saber de un jefe espera a que acabe el cartel de su llegada, y se dice una vez', () => {
  const { hud, w, see } = table();
  const kind = EnemyKind.EmberColossus,
    { comes } = ENEMY_CARDS[kind].words!;
  const says = (): string => {
    see();
    return at('#banner').classes.has('show') ? at('#banner').textContent : '';
  };
  Object.assign(w, { leg: Leg.LastNight, night: true });
  hud.banner(comes[0]);
  w.spawnEnemy(kind, 0, -80)!.state = 'walk';
  expect(says()).toBe(comes[0]);
  unsay(hud, comes[0]);
  const tip = says();
  expect(tip).toMatch(/^Las piedras rebotan en su costra/);
  unsay(hud, tip);
  expect(says()).toBe('');
});

it('que un jefe vaya a perder fuerza espera a que se lea el peligro, y le deja el sitio al siguiente', () => {
  const { w, hud, see } = table();
  const banner = at('#banner');
  const says = (): string => (banner.classes.has('show') ? banner.textContent : '');
  const fewer = 'Son menos: la Reina irá perdiendo fuerza';
  w.addPlayer(1);
  Object.assign(w, { leg: Leg.LastNight, night: true });
  w.spawnEnemy(EnemyKind.NestQueen, 0, 0);
  see();
  hud.banner('¡La Reina se enfurece!');
  w.setAbsent(1, true);
  see();
  w.tick += sec(2);
  see();
  expect(says()).toBe('¡La Reina se enfurece!');
  unsay(hud, '¡La Reina se enfurece!');
  w.tick++;
  see();
  expect(says()).toBe(fewer);
  hud.banner('¡Vuelve la Reina por la derecha!', 2, '', false, true);
  w.tick++;
  see();
  expect(says()).toBe('¡Vuelve la Reina por la derecha!');
  unsay(hud, '¡Vuelve la Reina por la derecha!');
  w.tick++;
  see();
  expect(says()).toBe('');
});

it('hasta que llegan las fichas de las mejoras no se enseña ninguna, y entonces nadie cree que la acaba de coger', () => {
  const hud = hudOn(),
    { iconOf } = hud;
  hud.iconOf = null;
  const standing = { sap: 2, waiting: 0, taken: [Upgrade.LongEmber], offer: [] };
  hud.sap(standing);
  expect(at('#taken').children).toEqual([]);
  hud.iconOf = iconOf;
  heard.length = 0;
  hud.sap(standing);
  expect([at('#taken').children.length, heard]).toEqual([1, []]);
});
