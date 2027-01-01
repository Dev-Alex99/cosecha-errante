import type { GameEvent } from './entities.ts';
import type { Works } from './village.ts';
import type { World } from './world.ts';

/**
 * Fingerprint of a game: two versions of the code that give the same one played the same game, bit by bit. It reads
 * the public state and the events, never private fields, so that moving the code around does not change it.
 * Not exported by index.ts: only tools and tests use it.
 */
export class StateHash implements Sink {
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

  enter(): void {}
  leave(): void {}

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

/** The state as plain data: numbers, or objects with the fields of an entity or the positions of a list. */
export interface PlainState {
  [field: string]: number | PlainState;
}

/** The same state as a StateHash reads, field by field: to say where two games differ. Much slower. */
export function readState(w: World): PlainState {
  const root: PlainState = {};
  const path: { parent: PlainState; name: string }[] = [];
  let here = root;
  world(
    {
      enter(field) {
        const parent = here,
          name = String(field);
        path.push({ parent, name });
        here = parent[name] = {};
      },
      leave() {
        here = path.pop()!.parent;
      },
      mix(n) {
        const { parent, name } = path.at(-1)!;
        parent[name] = n;
      },
    },
    w,
  );
  return root;
}

/** Receives the state in a fixed order: each number between entering and leaving the fields that contain it. */
interface Sink {
  enter(name: string | number): void;
  leave(): void;
  mix(n: number): void;
}

type Write<T> = (h: Sink, value: T) => void;
type Data<T> = { [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: T[K] };

const number: Write<number | boolean> = (h, value) => h.mix(Number(value));
/** Nothing is not the same as the first one. */
const orNone: Write<number | null> = (h, value) => h.mix(value ?? -1);

/** Its FNV-1a, because the hash only takes numbers. */
const text: Write<string> = (h, value) => {
  let n = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) n = Math.imul(n ^ value.charCodeAt(i), 0x01000193);
  h.mix(n >>> 0);
};

function list<T>(item: Write<T>): Write<{ values(): Iterable<T> }> {
  return (h, value) => {
    let count = 0;
    for (const each of value.values()) {
      h.enter(count++);
      item(h, each);
      h.leave();
    }
    h.enter('length');
    h.mix(count);
    h.leave();
  };
}

/** Lists every field, so a new one in the simulation does not compile until it is added here. */
function record<T>(fields: { [K in keyof Data<T>]: Write<T[K]> }): Write<T> {
  const entries = Object.entries(fields) as [keyof T, Write<unknown>][];
  return (h, value) => {
    for (const [key, write] of entries) {
      h.enter(key as string);
      write(h, value[key]);
      h.leave();
    }
  };
}

const events = list(record<GameEvent>({ type: number, x: number, y: number, a: number, target: number }));

const worksOn = record<Works>({ level: number, given: list(number), relic: number });

const world = record<World>({
  tick: number,
  phase: number,
  day: number,
  stretch: number,
  since: number,
  night: number,
  clock: number,
  hurry: record({ most: number, all: number, jumped: number }),
  overtime: number,
  difficulty: number,
  route: number,
  turn: orNone,
  biome: number,
  seed: number,
  beastHp: number,
  food: number,
  content: number,
  haste: number,
  tearful: number,
  distance: number,
  leg: number,
  sap: number,
  boons: list(number),
  choice: list(number),
  luck: number,
  compost: number,
  village: record({
    v: number,
    relics: list(number),
    works: (h, works) => {
      for (const [id, one] of Object.entries(works)) {
        h.enter(id);
        worksOn(h, one);
        h.leave();
      }
    },
  }),
  seeds: list(number),
  stock: list(number),
  iced: list(number),
  dimmed: list(number),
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
        run: number,
        loadT: number,
        load: number,
      }),
      aim: number,
      crop: number,
      hp: number,
      invuln: number,
      interactCd: number,
      grip: number,
      downed: number,
      downT: number,
      revive: number,
      moving: number,
      deed: number,
      deedCrop: number,
      deedAt: number,
      absent: number,
      kills: number,
      guest: number,
      hat: orNone,
      still: number,
      guarded: number,
      upgrades: list(number),
      offer: list(number),
      vote: orNone,
      road: orNone,
      ready: number,
    }),
  ),
  plots: list(
    record({ stage: number, crop: number, t: number, patience: number, compost: number, wild: number, frozen: number }),
  ),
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
      state: text,
      age: number,
      cooldown: number,
      brood: number,
      dx: number,
      dy: number,
      alone: number,
      burn: number,
      embers: number,
      crying: number,
      wept: number,
      thorns: number,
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
      hits: number,
      struck: number,
      radius: number,
      leaves: number,
    }),
  ),
  spoils: list(record({ x: number, y: number, yields: number, left: number })),
  pickups: list(record({ id: number, crop: number, x: number, y: number, lives: list(number), stays: number })),
  events,
});
