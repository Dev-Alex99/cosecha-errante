import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Btn,
  Crop,
  Deed,
  Ev,
  MOUTH,
  PLAYER,
  PLOTS,
  Phase,
  Stage,
  type GameEvent,
  type Player,
  type World,
} from '@ce/shared';
import type { Act } from '../src/entities/card.ts';
import { cardOf } from '../src/entities/events.ts';
import { deedCard } from '../src/entities/player.ts';
import { bodyAt, createBody, type FrameData } from '../src/render/moment.ts';
import { DELAY, farAway } from './far-away.ts';

const silenced = vi.hoisted((): number[] => []);
vi.mock('../src/sound/audio.ts', () => ({
  play() {},
  silence: (maker: number) => void silenced.push(maker),
  setScene() {},
  listenFrom() {},
}));

/** What it takes to go, to come back and to be drawn. */
const ROUND = 2 * DELAY + 8;
const [PLOT] = PLOTS;

beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
  silenced.length = 0;
});

const eventCard = (type: GameEvent['type'], a: number): Act => cardOf({ type, x: 0, y: 0, a, target: 0 });

/** What the body of that player is doing in a frame. */
const deedOf = (f: FrameData, id = 0): Deed => {
  const { deed } = bodyAt(
    f,
    f.b.players.find((p) => p.id === id)!,
    createBody(),
  );
  return deed.deed;
};

/** A quiet game in which that player stands on a plot, and the network has already told it. */
function standing(prepare: (w: World, body: Player) => void = () => {}, mates = 0) {
  const far = farAway({ mates });
  const { world, body, shown, drawn, undone, pass } = far;
  Object.assign(body.mover, PLOT);
  world.plots.forEach((plot) => Object.assign(plot, { stage: Stage.Empty, crop: Crop.Corn, t: 0 }));
  world.food = 50;
  prepare(world, body);
  pass(ROUND);
  shown.length = drawn.length = undone.length = 0;
  return far;
}

type Far = ReturnType<typeof farAway>;
/** The key goes down for a tick. */
function press({ hands, pass }: Far, buttons: number): void {
  // Standing still there is nowhere to dash to.
  Object.assign(hands, { buttons, mx: buttons & Btn.Dash ? 127 : 0 });
  pass(1);
  Object.assign(hands, { buttons: 0, mx: 0 });
}

const ripe = (w: World): void => void Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Chili });
const dry = (w: World): void => void Object.assign(w.plots[0], { stage: Stage.Dry, crop: Crop.Chili });
const hungry = (_: World, { mover }: Player): void => void Object.assign(mover, { x: MOUTH.x, y: MOUTH.y });
const nothing = (): void => {};

describe('lo que hace este jugador', () => {
  it.each<[string, number, number, (w: World, p: Player) => void, Act]>([
    ['disparar', Btn.Fire, Deed.Fire, nothing, deedCard(Deed.Fire, Crop.Corn)!],
    ['esquivar', Btn.Dash, Deed.Dash, nothing, deedCard(Deed.Dash, Crop.Corn)!],
    ['lanzar', Btn.Use, Deed.Use, nothing, deedCard(Deed.Use, Crop.Corn)!],
    ['plantar', Btn.Interact, Deed.Plant, nothing, eventCard(Ev.Plant, Crop.Corn)],
    ['regar', Btn.Interact, Deed.Water, dry, eventCard(Ev.Water, 0)],
    ['cosechar', Btn.Interact, Deed.Harvest, ripe, eventCard(Ev.Harvest, Crop.Chili)],
    ['alimentar', Btn.Interact, Deed.Feed, hungry, eventCard(Ev.Feed, Crop.Corn)],
  ])('%s empieza al pulsar, y no se repite cuando el servidor lo cuenta', (_, button, deed, prepare, act) => {
    const far = standing(prepare);
    const { body, shown, drawn, undone, pass } = far;
    press(far, button);
    expect(body.deed).not.toBe(deed);
    expect(deedOf(drawn.at(-1)!)).toBe(deed);
    expect(shown).toEqual([act]);
    pass(ROUND);
    expect(body.deed).toBe(deed);
    expect(shown.filter((one) => one === act)).toHaveLength(1);
    expect([undone, silenced]).toEqual([[], []]);
    // It goes on, and never starts again.
    const ages = drawn.map(({ mine }) => mine.deed.age);
    expect(ages).toEqual(ages.toSorted((a, b) => a - b));
  });

  it('la planta cambia al pulsar y no vuelve atrás mientras llega la respuesta', () => {
    const far = standing();
    const { drawn, pass } = far;
    press(far, Btn.Interact);
    pass(ROUND);
    expect(new Set(drawn.map(({ plots }) => plots[0].stage))).toEqual(new Set([Stage.Dry]));
  });

  it('dos cosas seguidas antes de la primera respuesta se ven las dos, una vez cada una', () => {
    const far = standing();
    const { shown, undone, world, pass } = far;
    press(far, Btn.Interact);
    pass(PLAYER.interactCooldown);
    press(far, Btn.Interact);
    expect(shown).toEqual([eventCard(Ev.Plant, Crop.Corn), eventCard(Ev.Water, 0)]);
    pass(ROUND);
    expect(world.plots[0].stage).toBe(Stage.Growing);
    expect(shown).toHaveLength(2);
    expect(undone).toEqual([]);
  });

  it('con la tecla apretada no hace más veces de las que hará el servidor', () => {
    const far = standing(hungry);
    const { hands, world, shown, undone, pass } = far;
    const before = world.stock[Crop.Corn];
    hands.buttons = Btn.Interact;
    pass(PLAYER.interactCooldown * 2 + 2);
    hands.buttons = 0;
    pass(ROUND);
    const fed = shown.filter((act) => act === eventCard(Ev.Feed, Crop.Corn));
    expect(fed.length).toBeGreaterThan(1);
    expect(fed).toHaveLength(before - world.stock[Crop.Corn]);
    expect(undone).toEqual([]);
  });

  it('caer y levantarse los decide el servidor, y se ven cuando lo cuenta', () => {
    const far = standing();
    const { world, body, drawn, pass } = far;
    press(far, Btn.Fire);
    pass(ROUND);
    world.hurtPlayer(body, PLAYER.hp);
    pass(ROUND);
    expect(drawn.map((f) => deedOf(f))).toContain(Deed.Fall);
    for (let i = 0; i < 40 && body.downed; i++) pass(30);
    pass(ROUND);
    expect(drawn.map((f) => deedOf(f))).toContain(Deed.Rise);
  });
});

describe('si el servidor lo rechaza', () => {
  it.each<[string, number, (w: World, p: Player) => void]>([
    ['otro cogió antes la última unidad', Btn.Use, (w) => w.stock.fill(0)],
    [
      'otro plantó antes ahí',
      Btn.Interact,
      (w) => Object.assign(w.plots[0], { stage: Stage.Growing, crop: Crop.Chili }),
    ],
    ['había caído', Btn.Fire, (w, p) => w.hurtPlayer(p, PLAYER.hp)],
    ['había terminado la partida', Btn.Interact, (w) => (w.phase = Phase.Lost)],
  ])('%s: el gesto se corta y no queda nada de él', (_, button, meanwhile) => {
    const far = standing();
    const { world, body, sent, drawn, undone, pass } = far;
    pass(DELAY);
    press(far, button);
    const { seq } = sent.at(-1)!;
    const { deed } = drawn.at(-1)!.mine.deed;
    expect(deed).not.toBe(Deed.None);
    meanwhile(world, body);
    pass(ROUND);
    expect(undone).toEqual([seq]);
    expect(silenced).toContain(-seq);
    const { mine, ghosts, plots, b } = drawn.at(-1)!;
    expect(mine.deed.deed).toBe(Deed.None);
    expect(ghosts).toEqual([]);
    expect(plots[0]).toEqual(b.plots[0]);
  });
});

describe('lo que hacen los demás', () => {
  it('se ve empezar una vez, cuando la pantalla llega a ese momento', () => {
    const { world, shown, drawn, pass } = standing(nothing, 1);
    const mate = world.players.get(1)!;
    world.begin(mate, Deed.Fire, Crop.Corn, world.tick);
    const { tick } = world;
    pass(ROUND);
    expect(shown.filter((act) => act === deedCard(Deed.Fire, Crop.Corn))).toHaveLength(1);
    const first = drawn.find((f) => deedOf(f, 1) === Deed.Fire)!;
    const { a, b, t } = first;
    expect(Math.abs(a.tick + t * (b.tick - a.tick) - tick)).toBeLessThanOrEqual(1);
  });

  it('lo que hicieron antes de llegar este jugador no se ve ahora', () => {
    const { world, shown, connect, pass } = standing(nothing, 1);
    world.begin(world.players.get(1)!, Deed.Fire, Crop.Corn, world.tick);
    connect();
    pass(ROUND);
    expect(shown).toEqual([]);
  });
});

it.each([0, 1, 2, 3])('la calabaza propia cae cuando se ve estallar (%i ticks después)', (wait) => {
  const far = standing((w) => (w.stock[Crop.Pumpkin] = 3));
  const { hands, drawn, shown, pass } = far;
  hands.crop = Crop.Pumpkin;
  pass(ROUND + wait);
  press(far, Btn.Use);
  expect(drawn.at(-1)!.ghosts).toHaveLength(1);
  let landed = -1,
    burst = -1;
  for (let i = 0; i < 90; i++) {
    pass(1);
    if (landed < 0 && drawn.at(-1)!.ghosts.length === 0) landed = i;
    if (burst < 0 && shown.includes(eventCard(Ev.Boom, 0))) burst = i;
  }
  expect(landed).toBeGreaterThan(0);
  expect(Math.abs(landed - burst)).toBeLessThanOrEqual(2);
});
