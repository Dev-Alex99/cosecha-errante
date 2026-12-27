import type { Recording } from '../../packages/shared/src/index.ts';
import { matchState, matchView } from './former.ts';
import type { Version } from './versions.ts';

export interface Result {
  /** Last tick played. */
  tick: number;
  ticks: number;
  /** Of the whole state after every tick. */
  hash: string;
  /** What the game threw, if it did. */
  error: string | null;
}

export interface Difference {
  field: string;
  base: string;
  here: string;
}

/** What two versions have in different places of the same state. */
class Pairing {
  readonly differences: Difference[] = [];
  /** Fields that only one version has, with * in place of the positions. Nothing to compare them with. */
  readonly onlyBase = new Set<string>();
  readonly onlyHere = new Set<string>();
  private readonly path: string[] = [];

  /** Walks plain data: objects, lists, maps and values. */
  walk(name: string, base: unknown, here: unknown): void {
    this.path.push(name);
    if (base instanceof Map && here instanceof Map) this.walkMap(base, here);
    else if (typeof base === 'object' && typeof here === 'object' && base !== null && here !== null)
      this.walkFields(base as Record<string, unknown>, here as Record<string, unknown>);
    // Zero and minus zero are the same place.
    else if (base !== here && !(Number.isNaN(base) && Number.isNaN(here))) this.differ(base, here);
    this.path.pop();
  }

  private differ(base: unknown, here: unknown): void {
    this.differences.push({ field: this.path.join('.'), base: brief(base), here: brief(here) });
  }

  private walkMap(base: Map<unknown, unknown>, here: Map<unknown, unknown>): void {
    for (const [key, value] of base) this.walk(String(key), value, here.get(key));
    for (const [key, value] of here) if (!base.has(key)) this.walk(String(key), undefined, value);
  }

  private walkFields(base: Record<string, unknown>, here: Record<string, unknown>): void {
    // The state counts its lists with a field; the snapshot has real ones.
    if (Array.isArray(base) && Array.isArray(here) && base.length !== here.length)
      this.walk('length', base.length, here.length);
    for (const key in base)
      if (key in here) this.walk(key, base[key], here[key]);
      else this.onlyBase.add(this.shape(key));
    for (const key in here) if (!(key in base)) this.onlyHere.add(this.shape(key));
  }

  /** The same field of every enemy, player and so on is one field: enemies.3.hp is enemies.*.hp. */
  private shape(key: string): string {
    return [...this.path, key].map((part) => (/^\d+$/.test(part) ? '*' : part)).join('.');
  }
}

/** Where the state of two games differs, each one read by its own version. */
export function stateDifferences(base: unknown, here: unknown): Difference[] {
  const pairing = new Pairing();
  matchState(base);
  pairing.walk('estado', base, here);
  return pairing.differences;
}

function brief(value: unknown): string {
  if (value === undefined) return 'no está';
  return typeof value === 'number' || typeof value === 'boolean' ? String(value) : 'está';
}

export interface Comparison extends Result {
  /** Fields that differ after `tick`, the first one where the two versions part. Empty if they never do. */
  differences: Difference[];
  onlyBase: Set<string>;
  onlyHere: Set<string>;
}

const GOES_ON = 'sigue';
const ENDS = 'termina';

/** One version playing one recording. */
class Run {
  readonly hash;
  readonly replay;
  private readonly version: Version;

  constructor(version: Version, recording: Recording) {
    this.version = version;
    this.replay = new version.Replay(recording);
    this.hash = new version.StateHash();
  }

  /** Plays a tick and says how it went: GOES_ON, ENDS or what it threw. */
  advance(): string {
    let how: string;
    try {
      how = this.replay.next() ? GOES_ON : ENDS;
    } catch (error) {
      how = `lanza ${String(error)}`;
    }
    this.hash.add(this.replay.world);
    return how;
  }

  state(): unknown {
    return this.version.readState(this.replay.world);
  }
}

const errorOf = (how: string): string | null => (how === ENDS ? null : how);

export function play(version: Version, recording: Recording): Result {
  const run = new Run(version, recording);
  let ticks = 0;
  for (;;) {
    const how = run.advance();
    if (how === GOES_ON) ticks++;
    else return { tick: run.replay.world.tick, ticks, hash: run.hash.toString(), error: errorOf(how) };
  }
}

/**
 * Plays a recording with two versions at the same time and stops at the first tick where they differ: in the state, or
 * in what each one's client reads from its snapshot. The bytes of the snapshot may change.
 */
export function compare(baseVersion: Version, hereVersion: Version, recording: Recording): Comparison {
  const base = new Run(baseVersion, recording),
    here = new Run(hereVersion, recording);
  const onlyBase = new Set<string>(),
    onlyHere = new Set<string>();
  for (let ticks = 0; ; ticks++) {
    const how = base.advance(),
      hereHow = here.advance();
    const pairing = new Pairing();
    if (how !== hereHow) pairing.differences.push({ field: '(la partida)', base: how, here: hereHow });
    // Equal hashes are the normal case, and much cheaper than walking every field.
    if (base.hash.toString() !== here.hash.toString()) {
      const [before, now] = [base.state(), here.state()];
      matchState(before);
      pairing.walk('estado', before, now);
    }
    matchView(base.replay.snapshot);
    pairing.walk('snapshot', base.replay.snapshot, here.replay.snapshot);

    const { differences } = pairing;
    if (differences.length === 0) {
      for (const field of pairing.onlyBase) onlyBase.add(field);
      for (const field of pairing.onlyHere) onlyHere.add(field);
    }
    if (differences.length > 0 || how !== GOES_ON) {
      const hash = here.hash.toString();
      return { tick: here.replay.world.tick, ticks, hash, error: errorOf(hereHow), differences, onlyBase, onlyHere };
    }
  }
}
