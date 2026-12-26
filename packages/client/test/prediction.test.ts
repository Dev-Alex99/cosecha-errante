import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Btn,
  DT,
  Ev,
  GameHost,
  PLAYER,
  TICK_RATE,
  decodeInput,
  encodeInput,
  type Player,
  type PlayerInput,
} from '@ce/shared';
import type { Act } from '../src/entities/card.ts';
import { cardOf } from '../src/entities/events.ts';
import { Game } from '../src/game.ts';
import type { Hud } from '../src/hud.ts';
import type { Controls } from '../src/input.ts';
import type { Link } from '../src/net.ts';
import type { FrameData, Moment } from '../src/render/moment.ts';
import type { View } from '../src/render/view.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {}, silence() {}, setScene() {}, listenFrom() {} }));

/** What the network takes each way, in ticks: 200 ms, so that there are always inputs without an answer. */
const DELAY = 6;
/** Positions travel in eighths of a unit. */
const EXACT = 0.2;

interface Spot {
  x: number;
  y: number;
}
const distance = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The tick that is on the screen, with decimals. */
const momentOf = ({ a, b, t }: Moment): number => a.tick + t * (b.tick - a.tick);

/** The real Game and the real host, with a slow network between them that neither loses nor reorders anything. */
function farAway() {
  const host = new GameHost(2, () => 7);
  host.join();
  host.command(0, { t: 'start' });
  let now = 0,
    quietUntil = 0;
  const up: { at: number; bytes: Uint8Array }[] = [],
    down: { at: number; bytes: Uint8Array }[] = [];
  const arrived = (wire: typeof up): Uint8Array[] =>
    wire.splice(0, wire.filter(({ at }) => at <= now).length).map(({ bytes }) => bytes);
  const sent: PlayerInput[] = [];
  const drawn: FrameData[] = [];
  const shown: Act[] = [];
  /** How many times the link was given time: alone, that is what moves the game. */
  const updates = { count: 0 };
  const link: Link = {
    onMessage() {},
    onSnapshot() {},
    onStatus() {},
    send() {},
    update() {
      updates.count++;
    },
    leave: () => Promise.resolve(),
    sendInput(i) {
      sent.push(i);
      up.push({ at: now + DELAY, bytes: encodeInput(i) });
    },
  };
  const hands = { mx: 0, my: 0, buttons: 0 };
  const controls = { crop: 0, sample: () => ({ ax: 50, ay: 0, crop: 0, ...hands }) };
  const view = {
    render: (_: number, f: FrameData | null) => f && drawn.push({ ...f }),
    show: (act: Act) => void shown.push(act),
    enemyBorn() {},
    enemyStruck() {},
    playerStruck() {},
    undo() {},
    hurtShake() {},
  };
  const hud = { update() {}, banner() {}, hand() {} };
  const game = new Game(link, view as unknown as View, hud as unknown as Hud, controls as unknown as Controls);
  /** Where each input left the body on the server. */
  const reached = new Map<number, Spot>();
  const { world } = host;
  const body: Player = world.players.get(0)!;
  const apply = world.applyInput.bind(world);
  world.applyInput = (id, input) => {
    apply(id, input);
    reached.set(input.seq, { x: body.mover.x, y: body.mover.y });
  };
  /** One tick of everything, drawn in as many frames as asked. */
  const pass = (ticks: number, frames = 1): void => {
    for (let i = 0; i < ticks; i++) {
      now++;
      for (const bytes of arrived(up)) host.input(0, decodeInput(bytes)!);
      const news = host.step()?.get(0);
      if (news) down.push({ at: Math.max(now + DELAY, quietUntil), bytes: news.snapshot });
      for (const bytes of arrived(down)) link.onSnapshot(bytes);
      for (let f = 0; f < frames; f++) game.frame(DT / frames);
    }
  };
  /** What the server says takes that long to arrive, and then comes all at once. What the player does still gets there. */
  const quiet = (ticks: number): void => {
    quietUntil = now + ticks;
  };
  /** On another connection: nothing of the one before arrives any more. */
  const connect = (): void => {
    up.length = down.length = 0;
    host.reconnect(0);
    game.welcome(0, 2);
  };
  connect();
  // Until the first inputs have had their answer.
  pass(4 * DELAY);
  return { game, link, connect, quiet, body, world, hands, sent, drawn, shown, updates, reached, pass };
}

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
