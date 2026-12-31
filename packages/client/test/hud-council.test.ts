import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BARN, Boon, Crop, World, decodeSnapshot, encodeSnapshot, runState } from '@ce/shared';
import type { Assets } from '../src/art/atlas.ts';
import { councilOf } from '../src/council.ts';
import { Hud } from '../src/hud.ts';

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
  vi.stubGlobal('window', { setTimeout: () => 0 });
});
afterEach(() => vi.unstubAllGlobals());

function table() {
  const hud = new Hud({ image: () => ({ width: 8, height: 8 }) } as unknown as Assets);
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const see = (): void => {
    hud.shell(councilOf(runState(w, 0), 0));
    hud.update(decodeSnapshot(encodeSnapshot(w)), 0, Crop.Corn, '', false, w.shell().barn);
  };
  return { w, see };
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
