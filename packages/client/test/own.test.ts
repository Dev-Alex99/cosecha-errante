import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Btn,
  Crop,
  Deed,
  EnemyKind,
  Ev,
  MOUTH,
  PLAYER,
  PLOTS,
  Phase,
  Stage,
  type CropKind,
  type GameEvent,
  type Player,
  type PlayerView,
  type World,
} from '@ce/shared';
import type { Act } from '../src/entities/card.ts';
import { cardOf } from '../src/entities/events.ts';
import { deedCard } from '../src/entities/player.ts';
import { bodyAt, createBody, type FrameData } from '../src/render/moment.ts';
import { OwnDeeds } from '../src/own.ts';
import { DELAY, farAway } from './far-away.ts';

const silenced = vi.hoisted((): number[] => []);
const heard = vi.hoisted((): { cue: string; maker?: number }[] => []);
vi.mock('../src/sound/audio.ts', () => ({
  play: (cue: string, { maker }: { maker?: number } = {}) => void heard.push({ cue, maker }),
  silence: (maker: number) => void silenced.push(maker),
  setScene() {},
  listenFrom() {},
  prepare() {},
}));

/** What it takes to go, to come back and to be drawn. */
const ROUND = 2 * DELAY + 8;
const [PLOT] = PLOTS;

beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
  silenced.length = heard.length = 0;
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
  Object.assign(world, { food: 50, content: false });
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
    expect(drawn.at(-1)!.mine.deed.deed).toBe(deed);
    const { age } = drawn[0].mine.deed;
    expect(drawn.map(({ mine }) => mine.deed.age)).toEqual(drawn.map((_, i) => age + i));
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

it('lo que hace suena con el número de su orden, para poder callarlo, y lo de los demás no', () => {
  const far = standing(nothing, 1);
  press(far, Btn.Fire);
  const { seq } = far.sent.at(-1)!;
  const { sound } = deedCard(Deed.Fire, Crop.Corn)!;
  expect(heard).toContainEqual({ cue: sound, maker: -seq });
  far.pass(ROUND);
  heard.length = 0;
  far.world.begin(far.world.players.get(1)!, Deed.Fire, Crop.Corn, far.world.tick);
  far.pass(ROUND);
  expect(heard).toContainEqual({ cue: sound, maker: undefined });
});

it('sus piernas no esperan al servidor', () => {
  const { hands, drawn, pass } = standing();
  const moves = (mx: number, my: number): boolean => {
    Object.assign(hands, { mx, my });
    pass(1);
    return drawn.at(-1)!.mine.moving;
  };
  expect([moves(127, 0), moves(0, -127), moves(0, 0)]).toEqual([true, true, false]);
});

it('lo que gasta deja de estar en su mano al momento', () => {
  const far = standing((w, p) => {
    hungry(w, p);
    w.stock.fill(0);
    w.stock[Crop.Corn] = 1;
  });
  press(far, Btn.Use);
  far.shown.length = 0;
  press(far, Btn.Interact);
  expect(far.shown).toEqual([]);
});

it('al volver a la pestaña no sigue haciendo lo de antes', () => {
  const far = standing();
  press(far, Btn.Fire);
  vi.stubGlobal('document', { hidden: true });
  far.pass(4);
  vi.stubGlobal('document', { hidden: false });
  far.pass(1);
  expect(far.drawn.at(-1)!.mine.deed.deed).toBe(Deed.None);
});

it('un golpe lleva a quien le dio', () => {
  const { world, struck, pass } = standing();
  const wasp = world.spawnEnemy(EnemyKind.Wasp, 200, 0)!;
  world.hurtEnemy(wasp, 1, 0, 0, 0, 0);
  world.emit(Ev.Boom, 0, 0, 0);
  pass(ROUND);
  expect(struck).toEqual([EnemyKind.Wasp]);
});

it('la planta cambia cuando la pantalla llega, no cuando llega la noticia', () => {
  const { world, drawn, pass } = standing();
  Object.assign(world.plots[0], { stage: Stage.Ripe, crop: Crop.Corn });
  const { tick } = world;
  pass(ROUND);
  const { a, b, t } = drawn.find(({ plots }) => plots[0].stage === Stage.Ripe)!;
  const late = a.tick + t * (b.tick - a.tick) - tick;
  expect(late).toBeGreaterThanOrEqual(0);
  expect(late).toBeLessThanOrEqual(2);
});

it('contestada su orden, la parcela vuelve a ir con el resto de la pantalla', () => {
  const far = standing();
  press(far, Btn.Interact);
  far.pass(ROUND);
  far.drawn.length = 0;
  Object.assign(far.world.plots[0], { stage: Stage.Ripe, crop: Crop.Corn });
  const { tick } = far.world;
  far.pass(ROUND);
  const { a, b, t } = far.drawn.find(({ plots }) => plots[0].stage === Stage.Ripe)!;
  expect(a.tick + t * (b.tick - a.tick)).toBeGreaterThanOrEqual(tick);
});

it('con otra conexión no espera respuesta de la anterior', () => {
  const far = standing();
  press(far, Btn.Interact);
  far.connect();
  far.pass(ROUND);
  expect(far.undone).toEqual([]);
  const { mine, plots, b } = far.drawn.at(-1)!;
  expect(mine.deed.deed).toBe(Deed.None);
  expect(plots[0]).toEqual(b.plots[0]);
});

describe('si el servidor lo rechaza', () => {
  it('si mientras tanto hace otra cosa, esa sigue', () => {
    const far = standing();
    far.pass(DELAY);
    press(far, Btn.Interact);
    const { seq } = far.sent.at(-1)!;
    Object.assign(far.world.plots[0], { stage: Stage.Growing, crop: Crop.Chili });
    far.pass(DELAY);
    press(far, Btn.Fire);
    for (let i = 0; i < ROUND && far.undone.length === 0; i++) far.pass(1);
    expect(far.undone).toEqual([seq]);
    expect(far.drawn.at(-1)!.mine.deed.deed).toBe(Deed.Fire);
    far.pass(ROUND);
    expect(far.undone).toEqual([seq]);
  });

  it('lo que ya volaba desaparece con el gesto', () => {
    const far = standing();
    far.pass(DELAY);
    press(far, Btn.Use);
    far.world.stock.fill(0);
    let seen = 0;
    for (let i = 0; i < ROUND && far.undone.length === 0; i++) {
      seen = far.drawn.at(-1)!.ghosts.length;
      far.pass(1);
    }
    expect(seen).toBeGreaterThan(0);
    expect(far.drawn.at(-1)!.ghosts).toEqual([]);
  });

  it('si otro se adelanta, se ve lo suyo aunque la respuesta aún no haya llegado', () => {
    const far = standing();
    Object.assign(far.world.plots[0], { stage: Stage.Growing, crop: Crop.Chili, t: 60 });
    press(far, Btn.Interact);
    expect(far.drawn.at(-1)!.plots[0].stage).toBe(Stage.Dry);
    for (let i = 0; i < ROUND && far.game.latest!.plots[0].stage !== Stage.Growing; i++) far.pass(1);
    expect(far.undone).toEqual([]);
    far.pass(1);
    expect(far.drawn.at(-1)!.plots[0]).toMatchObject({ stage: Stage.Growing, crop: Crop.Chili });
  });

  it('una planta arrancada no deja su edad a la siguiente', () => {
    const far = standing((w) => {
      ripe(w);
      w.plots[0].t = 200;
    });
    expect(far.game.latest!.plots[0].progress).toBeGreaterThan(0);
    press(far, Btn.Interact);
    expect(far.drawn.at(-1)!.plots[0]).toMatchObject({ stage: Stage.Empty, progress: 0 });
  });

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

it('lo rechazado no se lleva los sucesos de otros', () => {
  const far = farAway();
  const s = structuredClone(far.game.latest!);
  const own = new OwnDeeds();
  Object.assign(s, { ack: 5, events: [{ type: Ev.Boom, x: 1, y: 2, a: 3, target: 0 }] });
  s.plots[0].stage = Stage.Empty;
  expect(own.interact(5, PLOT.x, PLOT.y, Crop.Corn, s)).toMatchObject({ deed: Deed.Plant });
  expect(own.settle(s, s.players[0])).toEqual([5]);
  expect(s.events).toHaveLength(1);
});

it('lo que hizo otro en otra parcela no se toma por lo suyo', () => {
  const far = farAway();
  const planted = { type: Ev.Plant, x: PLOT.x, y: PLOT.y, a: Crop.Corn, target: 0 };
  const settle = (event: GameEvent): number[] => {
    const s = structuredClone(far.game.latest!);
    const own = new OwnDeeds();
    s.plots[0].stage = Stage.Empty;
    own.interact(5, PLOT.x, PLOT.y, Crop.Corn, s);
    Object.assign(s, { ack: 5, events: [event] });
    return own.settle(s, { ...s.players[0], deed: Deed.Plant, deedCrop: Crop.Corn, deedAge: 0 });
  };
  expect(settle(planted)).toEqual([]);
  for (const other of [{ x: 0 }, { y: 0 }, { a: Crop.Chili }, { type: Ev.Water }])
    expect(settle({ ...planted, ...other })).toEqual([5]);
});

describe('la respuesta del servidor', () => {
  /** What waits for an answer, by the number of its order, and what the server says it did last. */
  const settle = (orders: [seq: number, deed: Deed, crop: CropKind][], done: Partial<PlayerView>, ack = 9) => {
    const s = structuredClone(farAway().game.latest!);
    Object.assign(s, { ack, events: [] });
    const me = { ...s.players[0], deed: Deed.None, deedAge: 0, ...done };
    const own = new OwnDeeds();
    for (const [seq, deed, crop] of orders) own.begin(s, seq, deed, crop);
    return { own, me, undone: own.settle(s, me) };
  };

  it('confirma la última que hizo y las de antes, y no se vuelve a enseñar', () => {
    const { own, me, undone } = settle(
      [
        [1, Deed.Dash, Crop.Corn],
        [2, Deed.Fire, Crop.Corn],
        [3, Deed.Use, Crop.Chili],
      ],
      { deed: Deed.Fire, deedCrop: Crop.Corn },
    );
    expect(undone).toEqual([3]);
    expect(me.deed).toBe(Deed.None);
    expect(own.now.deed).toBe(Deed.None);
  });

  it('no toma un cultivo por otro, ni una acción por otra', () => {
    const order: [number, Deed, CropKind] = [1, Deed.Use, Crop.Corn];
    expect(settle([order], { deed: Deed.Use, deedCrop: Crop.Corn }).undone).toEqual([]);
    const other = settle([order], { deed: Deed.Use, deedCrop: Crop.Chili });
    expect([other.undone, other.me.deed]).toEqual([[1], Deed.Use]);
    expect(settle([order], { deed: Deed.Fire, deedCrop: Crop.Corn }).undone).toEqual([1]);
  });

  it('lo que aún no ha leído ni se confirma ni se deshace', () => {
    const { own, undone } = settle([[10, Deed.Use, Crop.Pumpkin]], {});
    expect(undone).toEqual([]);
    expect(own.now).toMatchObject({ deed: Deed.Use, crop: Crop.Pumpkin, age: 0 });
  });

  it('rechazar una no corta la siguiente, y rechazar la última sí, aunque haya otra sin leer', () => {
    const first: [number, Deed, CropKind] = [1, Deed.Use, Crop.Corn];
    expect(settle([first, [10, Deed.Fire, Crop.Corn]], {}).own.now.deed).toBe(Deed.Fire);
    expect(settle([[10, Deed.Fire, Crop.Corn], first], {}).own.now.deed).toBe(Deed.None);
  });
});

describe('la parcela que toca este jugador', () => {
  const plant = () => {
    const s = structuredClone(farAway().game.latest!);
    Object.assign(s, { ack: 0, events: [] });
    s.plots[0].stage = Stage.Empty;
    const own = new OwnDeeds();
    const act = (seq: number): unknown => own.interact(seq, PLOT.x, PLOT.y, Crop.Corn, s);
    act(1);
    return { s, own, act };
  };

  it('no vuelve a la pantalla de antes mientras quede algo suyo sin contestar', () => {
    const { s, own, act } = plant();
    for (let i = 0; i < PLAYER.interactCooldown; i++) own.tick();
    act(2);
    const news = structuredClone(s);
    news.plots[0].stage = Stage.Dry;
    const answer = (ack: number, type: GameEvent['type'], deed: Deed): void => {
      const { x, y } = PLOT;
      Object.assign(news, { ack, tick: s.tick + 2 * ack, events: [{ type, x, y, a: 0, target: 0 }] });
      own.settle(news, { ...news.players[0], deed, deedCrop: Crop.Corn, deedAge: 0 });
    };
    answer(1, Ev.Plant, Deed.Plant);
    expect(own.plot(0, s.tick + 50)).toMatchObject({ stage: Stage.Growing });
    answer(2, Ev.Water, Deed.Water);
    expect(own.plot(0, s.tick)).not.toBeNull();
    expect(own.plot(0, s.tick + 50)).toBeNull();
    expect(own.plot(1, s.tick)).toBeNull();
  });

  it('al olvidar, nada de lo de antes cuenta', () => {
    const { s, own, act } = plant();
    own.forget();
    expect([own.now.deed, own.farm, own.plot(0, s.tick)]).toEqual([Deed.None, null, null]);
    expect(act(1)).toMatchObject({ deed: Deed.Plant });
    own.forget();
    expect(own.settle({ ...s, ack: 9 }, { ...s.players[0], deed: Deed.None })).toEqual([]);
    expect(own.plot(0, s.tick)).toBeNull();
  });
});
