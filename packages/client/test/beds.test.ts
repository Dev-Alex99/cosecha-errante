import { beforeEach, expect, it, vi } from 'vitest';
import { BEAST, Crop, PLOTS, PLOTS_OPEN, Stage, World, decodeSnapshot, encodeSnapshot } from '@ce/shared';
import { BED, BED_NEWS, BED_OPENS, EXTRA_BED_NEWS } from '../src/entities/land.ts';
import { CONTENT_NEWS } from '../src/alerts.ts';
import { BedNews } from '../src/changes.ts';
import { onlyKnown } from '../src/known.ts';
import type { Hud } from '../src/hud.ts';
import { table } from './table.ts';

beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
});

/** Somebody comes in now. In which step of the next ones a bed opens, and in which it is said. */
function coming(t: ReturnType<typeof table>, steps: number): { opens: number[]; says: number[] } {
  const { host, banners, beds, deliver } = t;
  host.join();
  const all = { opens: [] as number[], says: [] as number[] };
  for (let i = 0; i < steps; i++) {
    const [opened, said] = [beds.length, banners.length];
    deliver(1);
    if (beds.length > opened) all.opens.push(i);
    if (banners.length > said) all.says.push(i);
  }
  return all;
}

it('el bancal de quien entra a mitad se abre a la vista de todos, y se dice cuando ya no tapa nada', () => {
  const t = table();
  t.game.welcome(0, 2);
  t.deliver(60);
  // Whoever comes in finds those of the start already there.
  expect(t.beds).toEqual([]);
  expect(t.banners).toEqual([]);
  const { opens, says } = coming(t, 90);
  expect(t.beds).toEqual([5]);
  expect(t.shown).toContainEqual({ ...BED_OPENS, after: 0 });
  expect(t.banners).toEqual([BED_NEWS]);
  // Wherever they look from, the words and what opens are never on the screen at the same time.
  expect(says[0] - opens[0]).toBeGreaterThanOrEqual(BED.lasts - 1);
  expect(says[0] - opens[0]).toBeLessThan(BED.lasts + 6);
});

it('si la bestia cae cuando iba a decirse, nada tapa cómo ha acabado la partida', () => {
  const start = (): ReturnType<typeof table> => {
    const t = table();
    t.game.welcome(0, 2);
    t.deliver(60);
    return t;
  };
  const [said] = coming(start(), 90).says;
  // The last moments of the game are still to be seen when it has already ended.
  for (let before = 1; before <= 8; before++) {
    const t = start();
    coming(t, said - before);
    t.host.world.hurtBeast(9999);
    t.deliver(60);
    expect([before, t.banners]).toEqual([before, []]);
  }
});

it('si se abre otro antes o mientras se dice, se calla y se dice una vez al final', () => {
  for (const wait of [BED.lasts - 15, BED.lasts + 15]) {
    const t = table();
    t.game.welcome(0, 2);
    t.deliver(60);
    const first = coming(t, wait);
    t.unsaid.length = 0;
    const second = coming(t, 90);
    expect([first.opens.length, second.opens.length]).toEqual([1, 1]);
    expect(second.says).toHaveLength(1);
    expect(second.says[0] - second.opens[0]).toBeGreaterThanOrEqual(BED.lasts - 1);
    expect(t.unsaid).toEqual([BED_NEWS, EXTRA_BED_NEWS, CONTENT_NEWS]);
  }
});

it('lo que gana una bestia contenta se dice cuando lo que le dan la pone así, y no al empezar ni al perderlo', () => {
  const t = table();
  t.game.welcome(0, 2);
  t.deliver(60);
  t.host.world.food = BEAST.contentUntil - 10;
  t.deliver(60);
  expect(t.banners).toEqual([]);
  t.host.world.food = BEAST.content + 10;
  t.deliver(60);
  expect(t.banners).toEqual([CONTENT_NEWS]);
});

it('el reloj de otra partida empieza de nuevo, y lo que se abrió en la anterior no calla nada', () => {
  const said: string[] = [];
  const say = (text: string): void => void said.push(text);
  const hud = { banner: say, tip: say, unsay: () => {} } as unknown as Hud;
  const news = new BedNews();
  const tell = (tick: number, what: { beds?: number; news?: [string]; tip?: string }): void =>
    news.tell({ bedsOpen: () => {} }, hud, { beds: undefined, news: undefined, ...what }, tick);
  tell(5000, { beds: 4 });
  tell(5000 + BED.lasts - 1, { news: [BED_NEWS] });
  tell(5000 + BED.lasts - 1, { tip: CONTENT_NEWS });
  expect(said).toEqual([]);
  tell(50, { news: [BED_NEWS] });
  expect(said).toEqual([BED_NEWS]);
  tell(80, { tip: CONTENT_NEWS });
  expect(said).toEqual([BED_NEWS, CONTENT_NEWS]);
});

it('por dónde vienen se dice en los bordes, aunque se abra un bancal, y en el centro si eso no ha llegado', () => {
  const said: unknown[] = [];
  const told = (here: boolean, tick = here ? 101 : 900): unknown[] => {
    said.length = 0;
    const warn = (fronts: unknown): boolean => here && said.push(fronts) > 0;
    const hud = { banner: (text: string) => said.push(text), warn, unsay() {} } as unknown as Hud;
    const news = new BedNews();
    news.tell({ bedsOpen: () => {} }, hud, { beds: 4 }, 100);
    news.tell({ bedsOpen: () => {} }, hud, { fronts: [], news: ['¡Vienen!'] }, tick);
    return [...said];
  };
  expect(told(true)).toEqual([[]]);
  // Nor twice, once there is no bed opening.
  expect(told(true, 900)).toEqual([[]]);
  expect(told(false)).toEqual(['¡Vienen!']);
});

it('otra travesía con menos gente solo enseña los bancales de quienes la juegan', () => {
  const { host, game, drawn, begun, deliver } = table();
  game.welcome(0, 2);
  deliver(30);
  expect(begun).toHaveLength(1);
  expect(drawn.at(-1)!.plots).toHaveLength(PLOTS_OPEN[1]);
  host.leave(1);
  host.world.hurtBeast(9999);
  deliver(12);
  expect(begun).toHaveLength(1);
  host.command(0, { t: 'restart' });
  deliver(30);
  expect(begun).toHaveLength(2);
  expect(drawn.at(-1)!.plots).toHaveLength(PLOTS_OPEN[0]);
});

it('no pinta más parcelas de las que tienen sitio', () => {
  const s = decodeSnapshot(encodeSnapshot(new World(1)));
  const extra = {
    stage: Stage.Ripe,
    crop: Crop.Corn,
    progress: 0,
    patient: false,
    compost: false,
    wild: false,
    frozen: false,
    waits: false,
  };
  while (s.plots.length <= PLOTS.length) s.plots.push(extra);
  expect(onlyKnown(s).plots).toHaveLength(PLOTS.length);
});
