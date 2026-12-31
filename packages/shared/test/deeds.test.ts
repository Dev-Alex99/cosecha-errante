import { describe, expect, it } from 'vitest';
import {
  BEAST,
  Btn,
  CROPS,
  Crop,
  Deed,
  EnemyKind,
  Ev,
  MOUTH,
  NO_OWNER,
  PLAYER,
  PLOTS,
  Phase,
  Shot,
  Stage,
  World,
  choreAt,
  computeStats,
  decodeSnapshot,
  encodeSnapshot,
  helps,
  type PlayerInput,
  type PlayerView,
} from '../src/index.ts';

/** Two players, so that it shows whose each thing is. Whoever acts is number 1. */
function playing(): World {
  const w = new World(7);
  for (const id of [0, 1]) w.addPlayer(id);
  w.start();
  w.stock.fill(2);
  return w;
}
const stand = (w: World, x: number, y: number, id = 1): void => void Object.assign(w.players.get(id)!.mover, { x, y });
/** An input and the tick that follows it, as `GameHost` does. */
function press(w: World, buttons: number, crop: number = Crop.Corn, mx = 0): void {
  const input: PlayerInput = { seq: 1, mx, my: 0, ax: 100, ay: 0, buttons, crop };
  w.players.get(1)!.interactCd = 0;
  w.applyInput(1, input);
  w.step();
}
const seen = (w: World, id = 1): PlayerView => decodeSnapshot(encodeSnapshot(w)).players.find((p) => p.id === id)!;

describe('lo que hace un jugador dice quién, con qué y desde cuándo', () => {
  it.each<[string, number, number, number]>([
    ['disparar', Btn.Fire, Crop.Chili, Deed.Fire],
    ['usar el cultivo', Btn.Use, Crop.Pumpkin, Deed.Use],
    ['las dos cosas a la vez: queda el cultivo', Btn.Use | Btn.Fire, Crop.Corn, Deed.Use],
    ['esquivar', Btn.Dash, Crop.Corn, Deed.Dash],
  ])('%s', (_, buttons, crop, deed) => {
    const w = playing();
    stand(w, 0, 80);
    press(w, buttons, crop, buttons === Btn.Dash ? 127 : 0);
    expect(seen(w)).toMatchObject({ deed, deedCrop: crop, deedAge: 0 });
    expect(seen(w, 0).deed).toBe(Deed.None);
    for (let i = 0; i < 5; i++) w.step();
    expect(seen(w)).toMatchObject({ deed, deedCrop: crop, deedAge: 5 });
  });

  it.each<[string, number, number, number]>([
    ['plantar', Stage.Empty, Crop.Chili, Deed.Plant],
    ['regar lo que hay plantado', Stage.Dry, Crop.Pumpkin, Deed.Water],
    ['cosechar lo que hay plantado', Stage.Ripe, Crop.Pumpkin, Deed.Harvest],
  ])('%s', (_, stage, crop, deed) => {
    const w = playing();
    stand(w, PLOTS[3].x, PLOTS[3].y);
    w.plots[3] = { stage, crop: Crop.Pumpkin, t: 0, patience: 1, compost: false, wild: false, frozen: false };
    press(w, Btn.Interact, Crop.Chili);
    expect(seen(w)).toMatchObject({ deed, deedCrop: crop, deedAge: 0 });
  });

  it('alimentar, y no con la bestia llena ni sin nada que darle', () => {
    const w = playing();
    stand(w, MOUTH.x, MOUTH.y);
    press(w, Btn.Interact, Crop.Chili);
    expect(seen(w)).toMatchObject({ deed: Deed.Feed, deedCrop: Crop.Chili, deedAge: 0 });
    for (const change of [{ food: BEAST.foodMax - 1 }, { food: 5, stock: CROPS.map(() => 0) }]) {
      Object.assign(w, change);
      expect(choreAt(w, w.village, MOUTH.x, MOUTH.y, Crop.Chili)).toBeNull();
    }
  });

  it('sin partida en marcha no hay nada que hacer en la granja', () => {
    const w = playing();
    const { x, y } = PLOTS[0];
    expect(choreAt(w, w.village, x, y, Crop.Corn)).toEqual({ deed: Deed.Plant, crop: Crop.Corn, plot: 0 });
    w.phase = Phase.Won;
    expect(choreAt(w, w.village, x, y, Crop.Corn)).toBeNull();
  });

  it('caer y levantarse', () => {
    const w = playing();
    w.players.get(1)!.invuln = 0;
    w.hurtPlayer(w.players.get(1)!, PLAYER.hp);
    expect(seen(w)).toMatchObject({ deed: Deed.Fall, deedAge: 0 });
    // Alone.
    stand(w, 200, 0, 0);
    for (let i = 0; i < PLAYER.selfReviveTicks; i++) w.step();
    expect(seen(w)).toMatchObject({ deed: Deed.Rise, deedAge: 0, downed: false });
  });

  it('de lo que fue hace mucho no queda nada', () => {
    const w = playing();
    press(w, Btn.Fire);
    w.tick += 254;
    expect(seen(w)).toMatchObject({ deed: Deed.Fire, deedAge: 254 });
    w.tick += 1;
    expect(seen(w).deed).toBe(Deed.None);
    w.tick += 1000;
    expect(seen(w).deed).toBe(Deed.None);
  });
});

it('ayuda a levantarse quien está en pie y cerca', () => {
  const up = { downed: false, absent: false };
  const at = { x: 10, y: 0 };
  expect(helps(up, at, { x: 10 + PLAYER.reviveRange - 1, y: 0 })).toBe(true);
  expect(helps(up, at, { x: 10, y: PLAYER.reviveRange })).toBe(false);
  expect(helps({ ...up, downed: true }, at, at)).toBe(false);
  expect(helps({ ...up, absent: true }, at, at)).toBe(false);
});

it('el golpe dice a qué enemigo ha dado, lo dé quien lo dé', () => {
  const w = playing();
  const chili = w.spawnEnemy(EnemyKind.Chili, 100, 0)!,
    wasp = w.spawnEnemy(EnemyKind.Wasp, -100, 0)!;
  w.hurtEnemy(chili, 5, 1, 0, 0, 1);
  w.hurtEnemy(wasp, 6, 1, 0, 0, NO_OWNER);
  const { events } = decodeSnapshot(encodeSnapshot(w));
  expect(events).toEqual([
    { type: Ev.Hit, x: 100, y: 0, a: 5, target: EnemyKind.Chili },
    { type: Ev.Hit, x: -100, y: 0, a: 6, target: EnemyKind.Wasp },
  ]);
});

it('la bomba que el cliente enseña cae donde se apunta, sin pasar de su alcance', () => {
  const landing = (ax: number, ay: number): number[] => {
    const [bomb, ...more] = CROPS[Crop.Pumpkin].volley!(
      { mover: { x: 10, y: 20 }, aim: 0 },
      { ax, ay },
      computeStats([]),
    );
    expect(more).toEqual([]);
    expect(bomb.kind).toBe(Shot.Bomb);
    return [bomb.x + (bomb.vx * bomb.life) / 30, bomb.y + (bomb.vy * bomb.life) / 30].map(Math.round);
  };
  expect(landing(60, -40)).toEqual([60, -40]);
  expect(landing(10, 20)).toEqual([10, 20]);
  expect(landing(1010, 20)).toEqual([180, 20]);
});
