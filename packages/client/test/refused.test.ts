import { beforeEach, expect, it, vi } from 'vitest';
import { BEAST, Btn, Crop, MOUTH, Stage, Upgrade, runState, type CropKind } from '@ce/shared';
import { CROP_CARDS } from '../src/entities/index.ts';
import { table } from './table.ts';
import './all-cards.ts';

const heard = vi.hoisted((): string[] => []);
vi.mock('../src/sound/audio.ts', () => ({
  play: (cue: string) => void heard.push(cue),
  silence() {},
  setScene() {},
  prepare() {},
  listenFrom() {},
}));

beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
  heard.length = 0;
});

/** With both of them at the mouth, and a beast that is whole. */
function atMouth(food: number, upgrade?: number) {
  const all = table(),
    { host, game, shown, deliver } = all,
    w = host.world;
  for (const { mover } of w.players.values()) Object.assign(mover, { x: MOUTH.x, y: MOUTH.y });
  game.welcome(0, 2);
  if (upgrade !== undefined) for (const p of w.players.values()) p.upgrades = [upgrade as never];
  game.updateRun(runState(w, 0));
  w.stock.fill(9);
  w.beastHp = BEAST.hp;
  deliver(10);
  w.food = food;
  deliver(4);
  shown.length = heard.length = 0;
  /** What the beast does with each thing that `who` gives it while the key is held. */
  const give = (who: number, crop: CropKind, ticks = 1): (string | undefined)[] => {
    for (let i = 0; i < ticks; i++) {
      if (who === 0) Object.assign(all.controls, { crop, buttons: Btn.Interact });
      else host.input(who, { seq: w.tick + 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });
      deliver(1);
    }
    all.controls.buttons = 0;
    host.input(1, { seq: w.tick + 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop });
    deliver(12);
    return shown.flatMap(({ beast }) => beast ?? []);
  };
  return { ...all, give };
}

it.each([
  ['lo que da este jugador', 0],
  ['lo que dan los demás', 1],
])('%s a una bestia llena se le cae de la boca, y suena de otra manera', (_, who) => {
  const { give, shown, host } = atMouth(98);
  const before = host.world.stock[Crop.Corn];
  expect(give(who, Crop.Corn)).toEqual(['refuse']);
  const [card] = shown.filter(({ beast }) => beast === 'refuse');
  expect(card.clip).toBe(CROP_CARDS[Crop.Corn].refused.clip);
  expect(heard).toContain('beastFull');
  expect(heard).not.toContain('feed');
  // It is only how it looks: that unit is gone.
  expect(host.world.stock[Crop.Corn]).toBe(before - 1);
});

it('de cada cultivo caen sus trozos', () => {
  const crumbs = Object.values(Crop).map((crop) => CROP_CARDS[crop].refused.clip);
  expect(crumbs).toEqual(['corn', 'chili', 'pumpkin', 'onion'].map((fruit) => `full-beast.${fruit}Crumbs`));
});

it('cuenta con lo grandes que son las raciones propias, y las de los demás no se saben', () => {
  expect(atMouth(97, Upgrade.BigRation).give(0, Crop.Corn)).toEqual(['refuse']);
  expect(atMouth(97, Upgrade.BigRation).give(1, Crop.Corn)).toEqual(['eat']);
});

it('si le cabe, o le hace algo más, se lo come', () => {
  expect(atMouth(70).give(0, Crop.Corn)).toEqual(['eat']);
  expect(atMouth(70).give(1, Crop.Corn)).toEqual(['eat']);
  // When it is seen, it has already filled it: what counts is how it was before.
  expect(atMouth(96).give(1, Crop.Corn)).toEqual(['eat']);
  expect(atMouth(98).give(0, Crop.Chili)).toEqual(['eatChili']);
});

it('de una cebolla no quiere más cuando ya ha llorado todo y no hay qué regar ni qué crezca', () => {
  const given = (tearful: number, stage: number): (string | undefined)[] => {
    const { host, game, give, deliver } = atMouth(98),
      w = host.world;
    w.seeds = [Crop.Corn, Crop.Chili, Crop.Onion];
    game.updateRun(runState(w, 0));
    w.tearful = tearful + 2;
    w.plots[0].stage = stage;
    deliver(2);
    return give(0, Crop.Onion);
  };
  expect(given(BEAST.tearfulMax, Stage.Empty)).toEqual(['refuse']);
  expect(given(BEAST.tearfulMax, Stage.Dry)).toEqual(['eatOnion']);
  expect(given(0, Stage.Empty)).toEqual(['eatOnion']);
});

it('con la tecla apretada come mientras le cabe, y después ya no', () => {
  const all = atMouth(85).give(0, Crop.Corn, 40);
  const first = all.indexOf('refuse');
  expect(first).toBeGreaterThan(1);
  expect(all.slice(0, first).every((one) => one === 'eat')).toBe(true);
  expect(all.slice(first).every((one) => one === 'refuse')).toBe(true);
});

it('una ración generosa que se pierde no se ve más grande', () => {
  const { give, shown } = atMouth(98, Upgrade.BigRation);
  give(0, Crop.Corn);
  expect(shown).toHaveLength(1);
  const theirs = atMouth(98, Upgrade.BigRation);
  theirs.give(1, Crop.Corn);
  // Besides what their body does.
  expect(theirs.shown.flatMap(({ beast, clip }) => (beast ? [clip] : []))).toEqual([
    CROP_CARDS[Crop.Corn].refused.clip,
  ]);
});

it.each([
  ['lo que da este jugador', 0],
  ['lo que dan los demás', 1],
])('sazonado, %s también se le cae, y nada lo celebra', (_, who) => {
  const { give, shown, host } = atMouth(98, Upgrade.Seasoning);
  expect(give(who, Crop.Pumpkin)).toEqual(['refuse']);
  expect(shown.flatMap(({ beast, clip }) => (beast ? [clip] : []))).toEqual([CROP_CARDS[Crop.Pumpkin].refused.clip]);
  expect(shown.some(({ savours }) => savours)).toBe(false);
  expect([heard.includes('beastFull'), heard.includes('spice')]).toEqual([true, false]);
  // With a wound it is eaten, and does three times as much.
  host.world.beastHp = BEAST.hp - 50;
  host.world.food = 98;
  shown.length = heard.length = 0;
  expect(give(who, Crop.Pumpkin)).toContain('pleased');
  expect(heard).toContain('spice');
});

it('en la boca dice que está llena hasta que le cabe algo de verdad, sin parpadear', () => {
  const { host, hints, deliver } = atMouth(90);
  const says = (food: number): string => {
    host.world.food = food;
    deliver(4);
    return hints.at(-1)!;
  };
  expect(says(98.5)).toMatch(/^E · Dar maíz/);
  expect(says(100)).toBe('La bestia está llena');
  for (const food of [98, 96, 99.5, 96]) expect(says(food)).toBe('La bestia está llena');
  expect(says(94)).toMatch(/^E · Dar maíz/);
  expect(says(97)).toMatch(/^E · Dar maíz/);
});
