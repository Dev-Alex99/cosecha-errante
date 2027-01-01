import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BARROW,
  Btn,
  CROPS,
  Crop,
  ENEMIES,
  EnemyKind,
  Ev,
  PLAYER,
  Stage,
  TICK_RATE,
  Upgrade,
  runState,
  type PlayerInput,
  type UpgradeId,
  type World,
} from '@ce/shared';
import { cardOf } from '../src/entities/events.ts';
import { SAVED } from '../src/entities/waking.ts';
import { bodyAt, createBody, type Moment } from '../src/render/moment.ts';
import { DELAY, farAway, standing, type Spot } from './far-away.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {}, silence() {}, setScene() {}, listenFrom() {}, prepare() {} }));

/** Positions travel in eighths of a unit. */
const EXACT = 0.2;

const distance = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The tick that is on the screen, with decimals. */
const momentOf = ({ a, b, t }: Moment): number => a.tick + t * (b.tick - a.tick);

beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
});

it('con retraso, cada orden deja al personaje donde lo dejará el servidor cuando le llegue', () => {
  const { hands, sent, drawn, reached, pass } = farAway();
  const seen: { seq: number; at: Spot }[] = [];
  const walk = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      pass(1);
      // A frame on the tick shows where the body was before the input of that tick.
      seen.push({ seq: sent.at(-1)!.seq - 1, at: drawn.at(-1)! });
    }
  };
  for (const [mx, my, buttons] of [
    [127, 0, 0],
    [0, 127, Btn.Dash],
    [-90, 90, 0],
    [0, 0, 0],
    [-127, 0, Btn.Dash | Btn.Fire],
    [0, -127, 0],
  ]) {
    Object.assign(hands, { mx, my, buttons });
    walk(9);
  }
  Object.assign(hands, { mx: 0, my: 0, buttons: 0 });
  pass(2 * DELAY);
  expect(distance(seen[0].at, seen[9].at)).toBeGreaterThan(20);
  expect(Math.max(...seen.map(({ seq, at }) => distance(at, reached.get(seq)!)))).toBeLessThan(EXACT);
});

it.each([
  ['de lado', { x: 140, y: 40 }],
  ['hacia arriba', { x: 120, y: 20 }],
])('si el servidor lo mueve %s, llega a su sitio sin que se vea un salto', (_, to) => {
  const { body, drawn, pass } = farAway();
  const from = { x: 120, y: 40 };
  Object.assign(body.mover, from);
  pass(30, 2);
  drawn.length = 0;
  Object.assign(body.mover, to);
  pass(30, 2);
  const steps = drawn.slice(1).map((f, i) => distance(f, drawn[i]));
  expect(distance(drawn[0], from)).toBeLessThan(EXACT);
  expect(Math.max(...steps)).toBeLessThan(distance(from, to) / 2);
  expect(distance(drawn.at(-1)!, to)).toBeLessThan(EXACT);
});

it.each([
  ['de lado', { x: 120, y: 40 }, { x: -120, y: 40 }],
  ['hacia abajo', { x: 120, y: -50 }, { x: 120, y: 50 }],
])('si lo mueve muy lejos %s, aparece allí de una vez', (_, from, to) => {
  const { body, drawn, pass } = farAway();
  Object.assign(body.mover, from);
  pass(30, 2);
  drawn.length = 0;
  Object.assign(body.mover, to);
  pass(30, 2);
  expect(Math.max(...drawn.map((f) => Math.min(distance(f, from), distance(f, to))))).toBeLessThan(EXACT);
  expect(distance(drawn.at(-1)!, to)).toBeLessThan(EXACT);
});

it('al volver a su asiento está en su sitio desde el primer cuadro, sin deslizarse hasta él', () => {
  const { connect, body, link, drawn, pass } = farAway();
  Object.assign(body.mover, { x: 120, y: 40 });
  pass(30);
  Object.assign(body.mover, { x: 130, y: 20 });
  connect();
  const { onSnapshot } = link;
  link.onSnapshot = (bytes) => {
    onSnapshot(bytes);
    // Whatever was drawn while there was no news is another matter.
    drawn.length = 0;
    link.onSnapshot = onSnapshot;
  };
  pass(DELAY + 4, 2);
  expect(drawn.length).toBeGreaterThan(4);
  expect(Math.max(...drawn.map((f) => distance(f, body.mover)))).toBeLessThan(EXACT);
});

it('al caer se queda donde cayó, aunque siga pidiendo andar', () => {
  const { body, world, hands, drawn, pass } = farAway();
  hands.mx = 127;
  pass(10);
  world.hurtPlayer(body, PLAYER.hp);
  expect(body.downed).toBe(true);
  // What it takes to know, and to let go of what was predicted meanwhile.
  pass(DELAY + 20);
  expect(distance(drawn.at(-1)!, body.mover)).toBeLessThan(EXACT);
});

it('tras el silencio más largo que aguanta la conexión, tampoco se olvida ninguna orden', () => {
  const { hands, sent, drawn, reached, quiet, pass } = farAway();
  const last = (): [number, Spot] => [sent.at(-1)!.seq - 1, drawn.at(-1)!];
  const seen: [number, Spot][] = [];
  quiet(89);
  for (let i = 0; i < 120; i++) {
    hands.mx = i % 40 < 20 ? 127 : -127;
    pass(1);
    seen.push(last());
  }
  hands.mx = 0;
  pass(2 * DELAY);
  expect(Math.max(...seen.map(([seq, at]) => distance(at, reached.get(seq)!)))).toBeLessThan(EXACT);
});

it('si no contesta nadie nunca más, lo que recuerda no crece sin fin', () => {
  const { game, quiet, pass } = farAway();
  const { pending } = game as unknown as { pending: PlayerInput[] };
  quiet(Infinity);
  pass(400);
  const { length } = pending;
  pass(400);
  expect(pending).toHaveLength(length);
});

it.each([1, 2, 3])('si las noticias se retrasan %i ticks, lo que se ve no se para ni vuelve atrás', (late) => {
  const { drawn, quiet, pass } = farAway();
  // The first news from now on would arrive a tick after the trip.
  quiet(DELAY + 1 + late);
  drawn.length = 0;
  pass(40);
  const moments = drawn.map(momentOf);
  expect(Math.min(...moments.slice(1).map((m, i) => m - moments[i]))).toBeGreaterThan(0.5);
});

it('si se retrasan mucho y llegan juntas, lo que se ve queda a medio segundo de ellas como mucho', () => {
  const { world, drawn, quiet, pass } = farAway();
  quiet(80);
  pass(82);
  expect(world.tick - DELAY - momentOf(drawn.at(-1)!)).toBeLessThan(TICK_RATE / 2 + 5);
});

// How far from the edge of the first one it goes by, on its way to the middle of the second.
it.each([
  [0, 'near'],
  [5.5, 'near'],
  [6.5, 'far'],
] as const)('una piedra que pasa a %f de alguien da en la pantalla al mismo que en el servidor', (gap, whom) => {
  const { body, world, hands, drawn, pass } = farAway();
  Object.assign(body.mover, { x: 0, y: 100 });
  // Neither moves nor breaks.
  const nest = EnemyKind.Nest;
  world.enemies = [];
  const near = world.spawnEnemy(nest, 40, 100 - ENEMIES[nest].radius - gap)!,
    far = world.spawnEnemy(nest, 80, 100)!;
  const struck: number[] = [];
  const hurt = world.hurtEnemy.bind(world);
  world.hurtEnemy = (e, ...how) => {
    struck.push(e.id);
    hurt(e, ...how);
  };
  pass(30);
  Object.assign(hands, { ax: 300, ay: 100, buttons: Btn.Fire });
  pass(1);
  hands.buttons = 0;
  const [stone] = drawn.at(-1)!.ghosts;
  pass(30);
  const { id } = { near, far }[whom];
  expect([stone.struck, struck]).toEqual([id, [id]]);
});

describe('con la pestaña oculta', () => {
  const hide = (hidden: boolean): void => void vi.stubGlobal('document', { hidden });

  it('no se envía nada ni avanza la partida, aunque el navegador siga dando cuadros', () => {
    const { hands, sent, drawn, updates, pass } = farAway();
    hands.mx = 127;
    pass(5);
    hide(true);
    sent.length = drawn.length = updates.count = 0;
    pass(200);
    expect([sent.length, drawn.length, updates.count]).toEqual([0, 0, 0]);
  });

  // One after another, because how far behind the picture is depends on the snapshot it comes back in.
  it.each([60, 63, 66, 69, 72, 75])('al volver tras %i ticks se juega al instante', (ticks) => {
    const { body, world, hands, sent, drawn, shown, updates, pass } = farAway();
    hands.mx = 127;
    pass(10);
    // Known, but not yet seen when the tab is hidden.
    world.emit(Ev.Boom, 0, 0, 0);
    pass(DELAY + 1);
    hands.buttons = Btn.Fire;
    pass(1);
    hands.buttons = 0;
    expect(drawn.at(-1)!.ghosts).toHaveLength(1);
    hide(true);
    shown.length = 0;
    pass(ticks);
    world.emit(Ev.Boom, 0, 0, 0);
    pass(DELAY + 2);
    hide(false);
    sent.length = drawn.length = updates.count = 0;
    const from = { x: body.mover.x, y: body.mover.y };
    pass(1);
    expect([sent.length, updates.count]).toEqual([1, 1]);
    const [{ a, b, t, x, y, ghosts }] = drawn;
    expect(ghosts).toEqual([]);
    expect(distance({ x, y }, from)).toBeLessThan(EXACT);
    // What it knows of the others is as recent as always.
    expect(world.tick - momentOf({ a, b, t })).toBeLessThanOrEqual(DELAY + 5);
    pass(1);
    expect(drawn[1].x - x).toBeGreaterThan(3);
    pass(20);
    expect(shown).not.toContain(cardOf({ type: Ev.Boom, x: 0, y: 0, a: 0, target: 0 }));
    expect(body.mover.x - from.x).toBeGreaterThan(20);
  });
});

describe('con la carretilla', () => {
  /** Next to three plants that are ready. They press at the first one and go away, and at some point that happens there. */
  function leaves(
    meanwhile: (far: ReturnType<typeof standing>, tick: number) => void = () => {},
    prepare: (w: World) => void = () => {},
  ) {
    const far = standing((w, body) => {
      body.upgrades = [Upgrade.Barrow];
      w.stock.fill(0);
      for (const i of [0, 1, 2]) Object.assign(w.plots[i], { stage: Stage.Ripe, crop: Crop.Chili });
      prepare(w);
    });
    far.game.updateRun(runState(far.world, 0));
    const seen: { seq: number; at: Spot; load: unknown; drawn: unknown }[] = [];
    for (let i = 0; i < 90; i++) {
      Object.assign(far.hands, { mx: i < 2 ? 0 : 90, my: i < 2 ? 0 : 60, buttons: i === 1 ? Btn.Interact : 0 });
      meanwhile(far, i);
      far.pass(1);
      const f = far.drawn.at(-1)!,
        { x, y, mine } = f;
      const { load } = bodyAt(f, f.b.players[0], createBody());
      seen.push({ seq: far.sent.at(-1)!.seq - 1, at: { x, y }, load: mine.load, drawn: load });
    }
    Object.assign(far.hands, { mx: 0, my: 0 });
    far.pass(2 * DELAY);
    return { ...far, seen, off: seen.map(({ seq, at }) => distance(at, far.reached.get(seq)!)) };
  }

  it('coge todo el bancal y la empuja despacio desde que pulsa, y el servidor lo deja siempre donde se ve', () => {
    const { seen, off, shown, undone, world } = leaves();
    expect(Math.max(...off)).toBeLessThan(EXACT);
    const loaded = seen.filter(({ load }) => load === Crop.Chili);
    expect(loaded[0]).toBe(seen[1]);
    expect(seen.map(({ drawn }) => drawn)).toEqual(seen.map(({ load }) => load));
    expect(loaded.length).toBeGreaterThan(BARROW.ticks - 3);
    expect(loaded.length).toBeLessThan(BARROW.ticks + 3);
    expect(seen.at(-1)!.load).toBeNull();
    const far = (from: number, to: number): number => distance(seen[from].at, seen[to].at);
    expect(far(10, 30) / far(68, 88)).toBeCloseTo(BARROW.pace, 1);
    expect(undone).toEqual([]);
    expect(shown.length).toBeGreaterThan(0);
    expect(world.plots.slice(0, 3).map(({ stage }) => stage)).toEqual([Stage.Empty, Stage.Empty, Stage.Empty]);
  });

  it('si alguien se adelantó con toda la cosecha, no la empuja: vuelve a andar como siempre', () => {
    const { seen, drawn, body, undone } = leaves(({ world }, tick) => {
      // While what they have pressed is on its way.
      if (tick === 3) for (const plot of world.plots.slice(0, 3)) Object.assign(plot, { stage: Stage.Growing, t: 0 });
    });
    expect(seen[5].load).toBe(Crop.Chili);
    expect(seen[2 * DELAY + 6].load).toBeNull();
    expect(undone).toHaveLength(1);
    expect(distance(drawn.at(-1)!, body.mover)).toBeLessThan(EXACT);
    expect(body.mover.loadT).toBe(0);
  });

  it('avisa de que no cabe contando las tres que va a coger, y no solo la de al lado', () => {
    const warns = (...upgrades: UpgradeId[]): unknown => {
      const far = standing((w, body) => {
        body.upgrades = upgrades;
        w.stock.fill(0);
        w.stock[Crop.Corn] = w.shell().barn - CROPS[Crop.Chili].yield;
        for (const i of [0, 1, 2]) Object.assign(w.plots[i], { stage: Stage.Ripe, crop: Crop.Chili });
      });
      far.game.updateRun(runState(far.world, 0));
      far.pass(1);
      return [far.told.tight, far.told.hint.includes('caben')];
    };
    expect(warns()).toEqual([false, false]);
    expect(warns(Upgrade.Barrow)).toEqual([true, true]);
  });

  it('si alguien se adelantó con una, lo suyo no suena ni se ve dos veces', () => {
    const acts = (meanwhile?: Parameters<typeof leaves>[0]): number => {
      const haul = cardOf({ type: Ev.Haul, x: 0, y: 0, a: 2, target: 0 });
      return leaves(meanwhile).shown.filter((act) => act === haul).length;
    };
    expect(acts()).toBe(1);
    expect(acts(({ world }, tick) => tick === 3 && Object.assign(world.plots[2], { stage: Stage.Empty }))).toBe(1);
  });

  it('solo se celebra haber salvado las que salieron de verdad, y no la que despertó mientras tanto', () => {
    const saved = (wakes: boolean): number => {
      const far = leaves(
        ({ world }, tick) => wakes && tick === 3 && Object.assign(world.plots[2], { stage: Stage.Empty }),
        (w) => {
          for (const i of [1, 2]) Object.assign(w.plots[i], { stage: Stage.Restless, t: 0 });
        },
      );
      return far.shown.filter((act) => act === SAVED).length;
    };
    expect(saved(false)).toBe(2);
    expect(saved(true)).toBe(1);
  });

  it('si alguien se adelantó solo con una, se lleva las demás y se ven vacías las tres', () => {
    const { off, drawn, world } = leaves(({ world }, tick) => {
      if (tick === 3) Object.assign(world.plots[2], { stage: Stage.Empty });
    });
    expect(Math.max(...off)).toBeLessThan(EXACT);
    expect(world.stock[Crop.Chili]).toBeGreaterThan(0);
    expect(
      drawn
        .at(-1)!
        .plots.slice(0, 3)
        .map(({ stage }) => stage),
    ).toEqual([Stage.Empty, Stage.Empty, Stage.Empty]);
  });
});
