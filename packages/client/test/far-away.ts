import {
  Btn,
  Crop,
  DT,
  GameHost,
  PLOTS,
  Stage,
  decodeInput,
  encodeInput,
  type Player,
  type PlayerInput,
  type World,
} from '@ce/shared';
import type { Act } from '../src/entities/card.ts';
import { Game } from '../src/game.ts';
import { SETS_OFF } from '../src/alerts.ts';
import type { Hud } from '../src/hud.ts';
import type { Controls } from '../src/input.ts';
import type { Link } from '../src/net.ts';
import type { FrameData } from '../src/render/moment.ts';
import type { Cast } from '../src/render/cast.ts';
import type { View } from '../src/render/view.ts';

/** What the network takes each way, in ticks: 200 ms, so that there are always inputs without an answer. */
export const DELAY = 6;
/** What it takes to go, to come back and to be drawn. */
export const ROUND = 2 * DELAY + 8;
export interface Spot {
  x: number;
  y: number;
}
/** The real Game and the real host, with a slow network between them that neither loses nor reorders anything. */
export function farAway({ mates = 0 } = {}) {
  const host = new GameHost(2, () => 7);
  for (let i = 0; i <= mates; i++) host.join();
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
  const undone: number[] = [];
  const beds: number[] = [];
  const banners: string[] = [];
  /** Where somebody was told that they got there just in time. */
  const cheers: Spot[] = [];
  /** The enemies that a blow reached, by their kind. */
  const struck: number[] = [];
  /** How many times the link was given time: alone, that is what moves the game. */
  const updates = { count: 0 },
    /** What the last frame says that the key does, and whether something does not fit. */
    told = { hint: '', tight: false };
  const link: Link = {
    waits: false,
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
  const hands = { mx: 0, my: 0, buttons: 0, crop: 0 };
  const controls = {
    get crop() {
      return hands.crop;
    },
    carry() {},
    sample: () => ({ ax: 50, ay: 0, ...hands }),
  };
  const view = {
    render: (_: number, f: FrameData | null) =>
      f && drawn.push({ ...f, mine: structuredClone(f.mine), plots: [...f.plots] }),
    show: (act: Act) => void shown.push(act),
    showDeath() {},
    enemyBorn() {},
    enemyStruck: (kind: number) => void struck.push(kind),
    playerStruck() {},
    raise() {},
    dim() {},
    bedsOpen: (first: number) => void beds.push(first),
    undo: (seq: number) => void undone.push(seq),
    changesOf: () => [],
    cheer: ({ x, y }: Spot) => void cheers.push({ x, y }),
  };
  const hud = {
    update: (...[, , , hint, tight]: Parameters<Hud['update']>) => void Object.assign(told, { hint, tight }),
    clear() {},
    // Every journey starts with that one.
    banner: (text: string) => {
      if (text !== SETS_OFF[0]) banners.push(text);
    },
    tip() {},
    begin() {},
    tell() {},
    hand() {},
  };
  const game = new Game(
    link,
    view as unknown as View,
    view as unknown as Cast,
    hud as unknown as Hud,
    controls as unknown as Controls,
  );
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
  return {
    host,
    banners,
    cheers,
    game,
    link,
    connect,
    quiet,
    body,
    world,
    hands,
    sent,
    drawn,
    shown,
    undone,
    struck,
    updates,
    told,
    reached,
    pass,
  };
}

/** A quiet game in which that player stands on a plot, and the network has already told it. */
export function standing(prepare: (w: World, body: Player) => void = () => {}, mates = 0) {
  const far = farAway({ mates });
  const { world, body, shown, drawn, undone, pass } = far;
  Object.assign(body.mover, PLOTS[0]);
  world.plots.forEach((plot) => Object.assign(plot, { stage: Stage.Empty, crop: Crop.Corn, t: 0 }));
  Object.assign(world, { food: 50, content: false });
  prepare(world, body);
  pass(ROUND);
  shown.length = drawn.length = undone.length = 0;
  return far;
}

export type Far = ReturnType<typeof farAway>;
/** The key goes down for a tick. */
export function press({ hands, pass }: Far, buttons: number): void {
  // Standing still there is nowhere to dash to.
  Object.assign(hands, { buttons, mx: buttons & Btn.Dash ? 127 : 0 });
  pass(1);
  Object.assign(hands, { buttons: 0, mx: 0 });
}
