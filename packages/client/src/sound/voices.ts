import { fromDb, type Group, type Sound, type SoundName } from './sounds.ts';

/** Everything the mixer needs to know to make a sound once. */
export interface Voice {
  id: number;
  pack: string;
  /** The part of the file, in seconds. */
  from: number;
  seconds: number;
  /** How fast it is played, which also changes its pitch. */
  rate: number;
  /** Multiplies the wave. */
  gain: number;
  /** From -1, left, to 1. */
  pan: number;
  group: Group;
  ducks: Sound['ducks'];
  /** It warns of a blow against whoever listens. */
  aimed: boolean;
}

export interface Ask {
  /** From whoever listens to where it happens, in units of the world. */
  dx?: number;
  dy?: number;
  /** The blow it warns of is for whoever listens. */
  aimed?: boolean;
  /** It is for everybody: no less for whoever listens than for the rest. */
  shared?: boolean;
  /** Who makes it, by its number. It does not start again while it lasts, and `leave` cuts it. */
  maker?: number;
  /** Seconds ago that it should have started. It ends when it would have ended. */
  late?: number;
  /** So many semitones higher than it was made. */
  up?: number;
}

/** Why something was not heard: too soon after the last one, no room for it, or already over. */
export type Refusal = 'gap' | 'voices' | 'late';

export interface Answer {
  voice: Voice | null;
  refused: Refusal | null;
  /** Those that have to stop to make room. */
  cut: number[];
}

/** At once, all together. */
export const MAX_VOICES = 24;
/** In dB: a warning for another player says less. With 2 for one of your own, some were lost in the thick of a fight. */
const AIMED = 4,
  NOT_AIMED = -6;
/** Above any priority. */
const AIMED_RANK = 10;
/** In dB. What tells you something important is always as loud. */
const VARIATION = { from: -1.5, to: 1, below: 4 } as const;
const PAN = { perUnit: 1 / 320, most: 0.8 } as const;
/** Farther than this, nothing makes the rest go down. */
const DUCKS_WITHIN = 260;

interface Sounding {
  id: number;
  name: SoundName;
  rank: number;
  until: number;
  maker: number | undefined;
  /** Of the interface, and not of the game. */
  aside: boolean;
}

const refuse = (refused: Refusal): Answer => ({ voice: null, refused, cut: [] });

/** Decides what is heard and how. It knows nothing about the browser, and the time is the one it is told, in seconds. */
export class Voices {
  private sounding: Sounding[] = [];
  private readonly last = new Map<SoundName, { at: number; take: number }>();
  private nextId = 1;
  private seed = 1;

  /** Its own chance: with Math.random, whether there is sound would change what is seen. */
  private random(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 2 ** 32;
  }
  private between(from: number, to: number): number {
    return from + (to - from) * this.random();
  }

  private take(sound: Sound, last: number | undefined): number {
    const { length } = sound.takes;
    if (last === undefined || length === 1) return Math.floor(this.random() * length);
    const other = Math.floor(this.random() * (length - 1));
    return other < last ? other : other + 1;
  }

  /** Makes room among `rivals`, from the oldest on, for something of that rank. False if there is nobody below it. */
  private makeRoom(rivals: readonly Sounding[], rank: number, cut: number[]): boolean {
    const [lowest] = rivals.toSorted((a, b) => a.rank - b.rank);
    if (lowest.rank >= rank) return false;
    this.sounding = this.sounding.filter((one) => one !== lowest);
    cut.push(lowest.id);
    return true;
  }

  /** Those that are over leave the list, and the rest keep their order. It is asked many times in a second. */
  private forget(now: number): void {
    const { sounding } = this;
    let kept = 0;
    for (let i = 0; i < sounding.length; i++) if (sounding[i].until > now) sounding[kept++] = sounding[i];
    sounding.length = kept;
  }

  private isMaking(maker: number | undefined, name: SoundName): boolean {
    if (maker === undefined) return false;
    for (let i = 0; i < this.sounding.length; i++)
      if (this.sounding[i].maker === maker && this.sounding[i].name === name) return true;
    return false;
  }

  /** Null if whoever makes it is already making it. */
  ask(name: SoundName, sound: Sound, now: number, ask: Ask = {}): Answer | null {
    const { dx = 0, dy = 0, aimed = false, shared = false, maker, late = 0, up = 0 } = ask;
    this.forget(now);
    if (this.isMaking(maker, name)) return null;
    const last = this.last.get(name);
    // One for you does not wait for the one that was for somebody else.
    if (last && (now - last.at) * 1000 < sound.gap && !aimed) return refuse('gap');

    const take = this.take(sound, last?.take);
    const [start, whole] = sound.takes[take];
    if (late >= whole) return refuse('late');
    const rank = sound.priority + (aimed ? AIMED_RANK : 0);
    const cut: number[] = [];
    const same = this.sounding.filter((one) => one.name === name);
    if (same.length >= sound.voices && !this.makeRoom(same, rank, cut)) return refuse('voices');
    if (this.sounding.length >= MAX_VOICES && !this.makeRoom(this.sounding, rank, cut)) return refuse('voices');

    const rate = 2 ** ((this.between(-sound.pitch, sound.pitch) + up) / 12);
    const away = sound.distance ? Math.hypot(dx, dy) : 0;
    const { full, half } = sound.distance ?? { full: 0, half: 1 };
    let db = sound.gain;
    // Of an enemy, and not of the game: somebody else has to dodge it.
    const foreign = maker !== undefined && sound.group === 'warnings' && !aimed && !shared;
    if (aimed) db += AIMED;
    if (foreign) db += NOT_AIMED;
    if (sound.priority < VARIATION.below) db += this.between(VARIATION.from, VARIATION.to);
    const voice: Voice = {
      id: this.nextId++,
      pack: sound.pack,
      from: start + late,
      seconds: whole - late,
      rate,
      gain: fromDb(db) / (1 + Math.max(0, away - full) / half),
      pan: sound.distance ? Math.max(-PAN.most, Math.min(PAN.most, dx * PAN.perUnit)) : 0,
      group: sound.group,
      ducks: away < DUCKS_WITHIN && !foreign ? sound.ducks : null,
      aimed,
    };
    this.last.set(name, { at: now, take });
    this.sounding.push({
      id: voice.id,
      name,
      rank,
      until: now + voice.seconds / rate,
      maker,
      aside: sound.group === 'interface',
    });
    return { voice, refused: null, cut };
  }

  /** Whoever made them is gone. Returns those that have to stop. */
  leave(maker: number, now: number): number[] {
    return this.drop(now, (one) => one.maker === maker);
  }

  /** The game stops: only what the interface says goes on. Returns those that have to stop. */
  halt(now: number): number[] {
    return this.drop(now, ({ aside }) => !aside);
  }

  private drop(now: number, which: (one: Sounding) => boolean): number[] {
    const dropped = this.sounding.filter(which);
    this.sounding = this.sounding.filter((one) => !which(one));
    return dropped.filter(({ until }) => until > now).map(({ id }) => id);
  }
}
