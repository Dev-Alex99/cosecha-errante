import type { GameEvent, World } from './world.ts';

/**
 * Fingerprint of a game: two versions of the code that give the same one played the same game, bit by bit. It reads
 * the public state and the events, never private fields, so that moving the code around does not change it.
 * Not exported by index.ts: only tools and tests use it.
 */
export class StateHash {
  private a = 0x9e3779b9;
  private b = 0x243f6a88;
  private readonly number = new Float64Array(1);
  private readonly words = new Uint32Array(this.number.buffer);

  /** Adds everything the world has now. */
  add(w: World): void {
    world(this, w);
  }

  /** Cheap enough for every tick, before `GameHost` sends the events and clears them. */
  addEvents(w: World): void {
    events(this, w.events);
  }

  mix(n: number): void {
    // Zero and minus zero are the same place.
    this.number[0] = n + 0;
    for (const word of this.words) {
      this.a = Math.imul(this.a ^ word, 0x9e3779b1);
      this.a ^= this.a >>> 15;
      this.b = Math.imul(this.b ^ word, 0x85ebca6b);
      this.b ^= this.b >>> 13;
    }
  }

  toString(): string {
    return [this.a, this.b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
  }
}

type Write<T> = (h: StateHash, value: T) => void;
type Data<T> = { [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: T[K] };

const number: Write<number | boolean> = (h, value) => h.mix(Number(value));

function list<T>(item: Write<T>): Write<{ values(): Iterable<T> }> {
  return (h, value) => {
    let count = 0;
    for (const each of value.values()) {
      item(h, each);
      count++;
    }
    h.mix(count);
  };
}

/** Lists every field, so a new one in the simulation does not compile until it is added here. */
function record<T>(fields: { [K in keyof Data<T>]: Write<T[K]> }): Write<T> {
  const entries = Object.entries(fields) as [keyof T, Write<unknown>][];
  return (h, value) => {
    for (const [key, write] of entries) write(h, value[key]);
  };
}

const events = list(record<GameEvent>({ type: number, x: number, y: number, a: number }));

const world = record<World>({
  tick: number,
  phase: number,
  day: number,
  night: number,
  clock: number,
  beastHp: number,
  food: number,
  distance: number,
  stock: list(number),
  players: list(
    record({
      id: number,
      mover: record({
        x: number,
        y: number,
        dashT: number,
        dashCd: number,
        dashX: number,
        dashY: number,
        fireCd: number,
        useCd: number,
      }),
      aim: number,
      crop: number,
      hp: number,
      invuln: number,
      interactCd: number,
      downed: number,
      downT: number,
      revive: number,
      moving: number,
      kills: number,
    }),
  ),
  plots: list(record({ stage: number, crop: number, t: number })),
  enemies: list(
    record({
      id: number,
      kind: number,
      x: number,
      y: number,
      hp: number,
      maxHp: number,
      kx: number,
      ky: number,
      windup: number,
      cooldown: number,
      charge: number,
      dx: number,
      dy: number,
      burn: number,
      hurt: number,
      lastHitBy: number,
    }),
  ),
  projectiles: list(
    record({
      id: number,
      kind: number,
      owner: number,
      x: number,
      y: number,
      vx: number,
      vy: number,
      life: number,
      damage: number,
    }),
  ),
  pickups: list(record({ id: number, crop: number, x: number, y: number, life: number })),
  events,
});
