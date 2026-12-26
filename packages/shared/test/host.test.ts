import { describe, expect, it } from 'vitest';
import { GameHost, TICK_RATE, decodeSnapshot, type PlayerInput } from '../src/index.ts';

const TICK_MS = 1000 / TICK_RATE;
const input = (seq: number): PlayerInput => ({ seq, mx: 0, my: 0, ax: 100, ay: 0, buttons: 0, crop: 0 });

interface Network {
  seconds: number;
  /** One-way trip in ms of an input sent at `sentAt`. */
  trip: (sentAt: number) => number;
  /** Speed of the client's clock: 1.002 runs 0.2% fast. */
  clock?: number;
}

/** One player sends an input per tick over an ordered connection, as TCP is, to the real host. */
function play({ seconds, trip, clock = 1 }: Network): { waits: { at: number; ms: number }[]; emptyTicks: number } {
  const host = new GameHost(1, () => 3);
  const id = host.join()!;
  host.start();
  const sentAt: number[] = [];
  const wire: { seq: number; at: number }[] = [];
  const waits: { at: number; ms: number }[] = [];
  let ack = 0,
    emptyTicks = 0,
    lastArrival = 0;
  for (let now = 0; now < seconds * 1000; now += TICK_MS) {
    // The client is a third of a tick out of phase, so that rounding never decides an arrival.
    for (;;) {
      const at = ((sentAt.length + 1 / 3) * TICK_MS) / clock;
      if (at > now) break;
      lastArrival = Math.max(lastArrival, at + trip(at));
      sentAt.push(at);
      wire.push({ seq: sentAt.length, at: lastArrival });
    }
    while (wire.length > 0 && wire[0].at <= now) host.input(id, input(wire.shift()!.seq));
    const next = decodeSnapshot(host.step()!.get(id)!).ack;
    if (next === ack && now > 1000) emptyTicks++;
    while (ack < next) waits.push({ at: now, ms: now - sentAt[ack++] });
  }
  return { waits, emptyTicks };
}

function meanWait(waits: { at: number; ms: number }[], from: number, to: number): number {
  const some = waits.filter((w) => w.at >= from * 1000 && w.at < to * 1000);
  return some.reduce((sum, w) => sum + w.ms, 0) / some.length;
}

function seeded(seed: number): () => number {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

describe('cola de inputs', () => {
  it('tras un corte de 300 ms con 80 ms de latencia, el retraso vuelve a su valor en menos de 5 s', () => {
    const cut = { from: 20_000, to: 20_300 };
    const { waits } = play({ seconds: 40, trip: (at) => 40 + (at >= cut.from && at < cut.to ? cut.to - at : 0) });
    const before = meanWait(waits, 5, 20);
    expect(meanWait(waits, 20.3, 21)).toBeGreaterThan(before + TICK_MS);
    expect(meanWait(waits, 25.3, 40)).toBeCloseTo(before, 3);
  });

  it('un reloj de cliente un 0,2% rápido no acumula retraso', () => {
    const { waits } = play({ seconds: 180, trip: () => 40, clock: 1.002 });
    expect(meanWait(waits, 160, 180)).toBeLessThan(meanWait(waits, 5, 20) + TICK_MS);
  });

  it('con 30 ms de variación, vaciar la cola no deja ticks sin input', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const random = seeded(seed);
      expect(play({ seconds: 60, trip: () => 75 + random() * 30 }).emptyTicks).toBe(0);
    }
  });

  it('una ráfaga tras el corte se recupera al momento, sin esperar a la ventana', () => {
    const cut = { from: 20_000, to: 20_400 };
    const { waits } = play({ seconds: 25, trip: (at) => 40 + (at >= cut.from && at < cut.to ? cut.to - at : 0) });
    // 12 inputs wait and one more goes out each tick: 7 ticks later no more than 5 are left.
    expect(meanWait(waits, 20.7, 20.8)).toBeLessThan(meanWait(waits, 5, 20) + 5 * TICK_MS);
  });

  it('con 60 ms de variación, menos de un tick de cada mil se queda sin input', () => {
    const seeds = 10,
      seconds = 60;
    let empty = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const random = seeded(seed);
      empty += play({ seconds, trip: () => 40 + random() * 60 }).emptyTicks;
    }
    expect(empty / (seeds * seconds * TICK_RATE)).toBeLessThan(0.001);
  });

  it('al reconectar no se arrastra lo que sobraba en la cola anterior', () => {
    const host = new GameHost(1, () => 3);
    const id = host.join()!;
    const ack = (): number => decodeSnapshot(host.step()!.get(id)!).ack;
    // Idle ticks to spend, then a queue that never drops below 4 for a whole window.
    while (host.world.tick < 30) host.step();
    let seq = 0,
      last = 0;
    for (let k = 0; k < 4; k++) host.input(id, input(++seq));
    while (host.world.tick < 60) {
      host.input(id, input(++seq));
      last = ack();
    }
    host.input(id, input(++seq));
    expect(ack()).toBe(last + 2);
    host.resetInputs(id);
    host.input(id, input(1));
    host.input(id, input(2));
    expect(ack()).toBe(1);
  });

  it('enviar inputs de más, incluso tras callar a propósito, no pasa de 12 más un 0,5%', () => {
    const host = new GameHost(1, () => 3);
    const id = host.join()!;
    const silence = 2 * TICK_RATE,
      flood = 60 * TICK_RATE;
    for (let t = 0; t < silence; t++) host.step();
    let seq = 0,
      applied = 0;
    for (let t = 0; t < flood; t++) {
      for (let k = 0; k < 5; k++) host.input(id, input(++seq));
      const world = host.world;
      const apply = world.applyInput.bind(world);
      world.applyInput = (who, i) => {
        applied++;
        apply(who, i);
      };
      host.step();
      world.applyInput = apply;
    }
    expect(applied).toBeLessThanOrEqual(flood * 1.005 + 12);
  });
});
