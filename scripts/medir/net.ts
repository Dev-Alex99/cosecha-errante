import { Game } from '../../packages/client/src/game.ts';
import type { Hud } from '../../packages/client/src/hud.ts';
import type { Controls } from '../../packages/client/src/input.ts';
import type { Link } from '../../packages/client/src/net.ts';
import type { Cast } from '../../packages/client/src/render/cast.ts';
import type { View } from '../../packages/client/src/render/view.ts';
import {
  BEAST,
  Btn,
  USUAL_SEEDS,
  GameHost,
  TICK_RATE,
  Upgrade,
  decodeInput,
  decodeSnapshot,
  encodeCommand,
  encodeInput,
  encodeSnapshot,
  isGameCommand,
  parseCommand,
  withAck,
  type Delivery,
  type Mover,
  type PlayerInput,
  type Seeds,
} from '../../packages/shared/src/index.ts';
import { Wire, type Net } from '../ver/wire.ts';
import type { QueueRule } from './rules.ts';

const TICK_MS = 1000 / TICK_RATE;
const FRAME_MS = 1000 / 60;
const SNAPSHOT_EVERY = 2;
/** The connection needs a moment to reach its rhythm. */
const WARM_UP_MS = 2000;

/** The real host with another rule for the queues. */
class RuledHost extends GameHost {
  private readonly rule: QueueRule;
  private readonly memory = new Map<number, { budget: number; decide: ReturnType<QueueRule['create']> }>();

  constructor(rule: QueueRule) {
    super(SNAPSHOT_EVERY, () => 3);
    this.rule = rule;
  }

  override step(): Map<number, Delivery> | null {
    const { world, rule, memory } = this;
    const { seats } = this as unknown as { seats: Map<number, { queue: PlayerInput[]; ack: number }> };
    for (const [id, seat] of seats) {
      let own = memory.get(id);
      if (!own) memory.set(id, (own = { budget: 0, decide: rule.create() }));
      const view = { queued: seat.queue.length, budget: Math.min(rule.bank, own.budget + rule.earn) };
      for (let n = own.decide(view, world.tick); n > 0 && view.budget >= 1 && seat.queue.length > 0; n--) {
        const input = seat.queue.shift()!;
        view.budget--;
        seat.ack = input.seq;
        world.applyInput(id, input);
      }
      own.budget = view.budget;
    }
    world.step();
    if (world.tick % SNAPSHOT_EVERY !== 0) return null;
    const base = encodeSnapshot(world);
    world.events.length = 0;
    return new Map([...seats].map(([id, seat]) => [id, { run: null, snapshot: withAck(base, seat.ack) }]));
  }
}

/** Null is the rule of the game. */
const createHost = (rule: QueueRule | null): GameHost =>
  rule ? new RuledHost(rule) : new GameHost(SNAPSHOT_EVERY, () => 3);

interface Journey {
  /** When each input was applied and how long it had waited since the player made it. */
  waits: { at: number; ms: number }[];
  /** Inputs applied between one snapshot and the next. The others see an even walk when it is always the same. */
  advances: number[];
  emptyTicks: number;
  ticks: number;
  /** What each snapshot corrected of what the player already saw: pixels, and ticks until the next shot. */
  corrections: { px: number; shot: number }[];
}

/** Who knows of the upgrades that the player carries: all there are. If the client does not, it predicts without them. */
export type Upgraded = 'nobody' | 'server' | 'both';

/** The real Game of the client against the real GameHost, with a virtual clock and network. */
function travel(
  net: Net,
  rule: QueueRule | null,
  seconds: number,
  seed: number,
  { clock = 1, upgraded = 'nobody' }: { clock?: number; upgraded?: Upgraded } = {},
): Journey {
  const host = createHost(rule);
  const id = host.join()!;
  host.command(0, { t: 'start' });
  const up = new Wire(seed * 2 + 1),
    down = new Wire(seed * 2 + 2);
  up.net = down.net = net;

  let now = 0;
  const born = new Map<number, number>();
  const link: Link = {
    waits: false,
    onMessage() {},
    onSnapshot() {},
    onStatus() {},
    send(m) {
      const text = encodeCommand(m);
      up.send(now, () => {
        const command = parseCommand(text);
        if (command && command !== 'outdated' && isGameCommand(command)) host.command(id, command);
      });
    },
    update() {},
    leave: () => Promise.resolve(),
    sendInput(i) {
      born.set(i.seq, now);
      const bytes = encodeInput(i);
      up.send(now, () => host.input(id, decodeInput(bytes)!));
    },
  };
  // A player who changes direction three times a second, never stops shooting, with every weapon, and dodges now and then.
  const controls = {
    crop: 0,
    seeds: USUAL_SEEDS,
    carry(seeds: Seeds) {
      this.seeds = seeds;
    },
    sample() {
      const angle = Math.floor(now / 350) * 2.4;
      const buttons = Btn.Fire | Btn.Use | (now % 1500 < 40 ? Btn.Dash : 0);
      return {
        mx: Math.round(Math.cos(angle) * 127),
        my: Math.round(Math.sin(angle) * 127),
        ax: 50,
        ay: 0,
        buttons,
        crop: this.seeds[Math.floor(now / 900) % this.seeds.length],
      };
    },
  };
  // Only the network matters: nobody looks.
  const nothing = (): void => {};
  const view = new Proxy({}, { get: () => nothing });
  const hud = view;
  const cast = new Proxy({}, { get: (_, name) => (name === 'changesOf' ? () => [] : nothing) });
  const game = new Game(
    link,
    view as unknown as View,
    cast as unknown as Cast,
    hud as unknown as Hud,
    controls as unknown as Controls,
  );
  game.welcome(id, SNAPSHOT_EVERY);

  if (upgraded !== 'nobody') host.world.players.get(id)!.upgrades = Object.values(Upgrade);

  const out: Journey = { waits: [], advances: [], emptyTicks: 0, ticks: 0, corrections: [] };
  const { mover } = game as unknown as { mover: Mover };
  const receive = (snapshot: Uint8Array): void => {
    const { x, y, fireCd, useCd } = mover;
    link.onSnapshot(snapshot);
    if (now > WARM_UP_MS)
      out.corrections.push({
        px: Math.hypot(mover.x - x, mover.y - y),
        shot: Math.abs(mover.fireCd - fireCd) + Math.abs(mover.useCd - useCd),
      });
  };
  let ack = 0,
    applied = 0,
    nextTick = 0,
    nextFrame = 0;
  const apply = host.world.applyInput.bind(host.world);
  host.world.applyInput = (who, i) => {
    applied++;
    const at = born.get(i.seq);
    born.delete(i.seq);
    if (at !== undefined && now > WARM_UP_MS) out.waits.push({ at: now, ms: now - at });
    apply(who, i);
  };
  while (now < seconds * 1000) {
    now = Math.min(nextTick, nextFrame);
    if (now === nextTick) {
      nextTick += TICK_MS;
      up.release(now);
      // An endless day: only the network matters here.
      Object.assign(host.world, { beastHp: BEAST.hp, food: BEAST.foodStart, distance: 0, clock: 1 });
      applied = 0;
      const deliveries = host.step();
      if (now > WARM_UP_MS) {
        out.ticks++;
        if (applied === 0) out.emptyTicks++;
      }
      const delivery = deliveries?.get(id);
      if (delivery) {
        const { run, snapshot } = delivery;
        const next = decodeSnapshot(snapshot).ack;
        if (now > WARM_UP_MS) out.advances.push(next - ack);
        ack = next;
        down.send(now, () => {
          if (run && upgraded !== 'server') game.updateRun(run);
          receive(snapshot);
        });
      }
    }
    if (now === nextFrame) {
      nextFrame += FRAME_MS;
      down.release(now);
      game.frame((FRAME_MS / 1000) * clock);
    }
  }
  return out;
}

const percent = (part: number, whole: number): number => (100 * part) / whole;

function meanWait(waits: Journey['waits'], fromSecond: number, toSecond: number): number {
  const some = waits.filter((w) => w.at >= fromSecond * 1000 && w.at < toSecond * 1000);
  return some.reduce((sum, w) => sum + w.ms, 0) / some.length;
}

/** Half the round trip each way, plus up to `extra` ms. */
const trip = (round: number, extra: number): Net => ({ ms: (round + extra) / 2, jitter: extra / 2, loss: 0 });

/** The networks of the audit. Round trip, and the most that each way can add to it. */
export const NETWORKS = {
  '80 ±10 ms': trip(80, 10),
  '150 ±30 ms': trip(150, 30),
  '150 ±30 ms, 1% pérdida': { ...trip(150, 30), loss: 0.01 },
  '200 ±60 ms, 2% pérdida': { ...trip(200, 60), loss: 0.02 },
  '80 ms, cortes de 400 ms': {
    ...trip(80, 10),
    cuts: Array.from({ length: 12 }, (_, i) => [i * 5000 + 3000, i * 5000 + 3400] as const),
  },
} as const satisfies Record<string, Net>;

export type NetworkName = keyof typeof NETWORKS;

export interface NetworkResult {
  /** From the player's key to the server, median, in ms. */
  delay: number;
  /** Snapshots, in %, in which the player did not advance two inputs: what the others see as a stutter. */
  uneven: number;
  /** Ticks without an input to apply, in %. */
  empty: number;
}

export function measureNetwork(name: NetworkName, rule: QueueRule | null, seeds: number): NetworkResult {
  const total = { delay: 0, uneven: 0, empty: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const { waits, advances, emptyTicks, ticks } = travel(NETWORKS[name], rule, 60, seed);
    const sorted = waits.map((w) => w.ms).toSorted((a, b) => a - b);
    total.delay += sorted[Math.floor(sorted.length / 2)];
    total.uneven += percent(advances.filter((n) => n !== SNAPSHOT_EVERY).length, advances.length);
    total.empty += percent(emptyTicks, ticks);
  }
  return { delay: total.delay / seeds, uneven: total.uneven / seeds, empty: total.empty / seeds };
}

export interface CorrectionResult {
  /** Pixels a snapshot moves the player: what 95 in 100 stay under, and the most. */
  p95: number;
  max: number;
  /** Snapshots, in %, that changed when the next shot comes out. */
  shots: number;
}

/** How far from the server the client predicts its own player, for a minute at 150 ms. */
export function measureCorrection(upgraded: Upgraded, seed: number): CorrectionResult {
  const { corrections } = travel(NETWORKS['150 ±30 ms'], null, 60, seed, { upgraded });
  const sorted = corrections.map(({ px }) => px).toSorted((a, b) => a - b);
  return {
    p95: sorted[Math.floor(sorted.length * 0.95)],
    max: sorted.at(-1)!,
    shots: percent(corrections.filter(({ shot }) => shot > 0).length, corrections.length),
  };
}

/** Seconds after a single cut of 300 ms until the delay is back for good, or Infinity. */
export function measureRecovery(rule: QueueRule | null): number {
  const CUT = [20_000, 20_300] as const,
    END = 40;
  const { waits } = travel({ ...trip(80, 0), cuts: [CUT] }, rule, END, 1);
  const before = meanWait(waits, 5, 20);
  let recovered = Infinity;
  for (let from = END - 0.5; from >= CUT[1] / 1000; from -= 0.1) {
    if (Math.abs(meanWait(waits, from, from + 0.5) - before) > TICK_MS / 2) break;
    recovered = from - CUT[1] / 1000;
  }
  return recovered;
}

/** Delay, in ms, that a client whose clock runs 0.2% fast piles up in three minutes. */
export function measureDrift(rule: QueueRule | null): number {
  const { waits } = travel(trip(80, 0), rule, 180, 1, { clock: 1.002 });
  return meanWait(waits, 160, 180) - meanWait(waits, 5, 20);
}

/** How much further, in %, someone who sends five times as many inputs gets in a minute. */
export function measureCheat(rule: QueueRule | null): number {
  const host = createHost(rule);
  const id = host.join()!;
  let seq = 0,
    applied = 0;
  host.world.applyInput = () => {
    applied++;
  };
  const ticks = 60 * TICK_RATE;
  for (let t = 0; t < ticks; t++) {
    for (let k = 0; k < 5; k++) host.input(id, { seq: ++seq, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 });
    host.step();
  }
  return percent(applied, ticks) - 100;
}

// Game asks whether the tab is hidden; there is no page here.
Object.defineProperty(globalThis, 'document', { value: { hidden: false }, configurable: true });
