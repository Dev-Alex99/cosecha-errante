import { DT, EnemyKind, Ev, Nest, type Enemy, type EnemyKind as Kind, type World } from '../src/index.ts';

/** The fight with one of the Queens. */
export interface Hunt {
  /** Seconds from when she comes until she falls. Null if she does not. */
  seconds: number | null;
  /** Of them, those of each of her phases: what she eats, what she lays and what she charges. */
  phases: [number, number, number];
  /** Of all her life, from 0 to 1: what she got back by eating, and what each thing took from her. */
  healed: number;
  plants: number;
  sling: number;
  tears: number;
  /** Plants she ate standing, and times that she dropped one. */
  eaten: number;
  dropped: number;
  /** Times that she made her gown anew because nobody attacked her, and times that somebody stopped her. */
  mended: number;
  torn: number;
  /** Nests that she laid, and those broken before they opened. */
  laid: number;
  broken: number;
  /** Charges, those that hit somebody and those that an awakened plant stopped. */
  charges: number;
  caught: number;
  crashed: number;
}

export type Hunts = Record<'hunt' | 'last', Hunt | null>;
const QUEENS: readonly (readonly [keyof Hunts, Kind])[] = [
  ['hunt', EnemyKind.NestQueen],
  ['last', EnemyKind.LastQueen],
];
export const huntOf = (usage: Hunts, kind: Kind): Hunt | null =>
  kind === EnemyKind.NestQueen ? usage.hunt : kind === EnemyKind.LastQueen ? usage.last : null;

const isBare = ({ state }: Pick<Enemy, 'state'>): boolean => BARE.has(state);
const BARE: ReadonlySet<string> = new Set(['shed', 'run', 'aim', 'charge', 'stuck', 'skid', 'gnash', 'rend']);

/** What is to be called after each tick, with where in `w.events` those of that tick start. */
export function watchQueens(w: World, usage: Hunts): (seen: number) => void {
  const last: Record<keyof Hunts, Pick<Enemy, 'state' | 'hp' | 'maxHp'> | null> = { hunt: null, last: null };
  return (seen) => {
    for (const [name, kind] of QUEENS) {
      const before = last[name],
        now = w.enemies.find((e) => e.kind === kind);
      last[name] = now ? { state: now.state, hp: now.hp, maxHp: now.maxHp } : null;
      if (!now) {
        const fight = usage[name];
        // As many ticks as there were in each phase.
        if (before && fight) fight.seconds = fight.phases.reduce((sum, part) => sum + part);
        continue;
      }
      const fight = (usage[name] ??= {
        seconds: null,
        phases: [0, 0, 0],
        healed: 0,
        plants: 0,
        sling: 0,
        tears: 0,
        eaten: 0,
        dropped: 0,
        mended: 0,
        torn: 0,
        laid: 0,
        broken: 0,
        charges: 0,
        caught: 0,
        crashed: 0,
      });
      fight.phases[isBare(now) ? 2 : now.brood > 0 ? 1 : 0] += DT;
      for (let i = seen; i < w.events.length; i++)
        if (w.events[i].type === Ev.Kill && w.events[i].a === Nest.Brood) fight.broken++;
      if (!before) continue;
      if (now.hp > before.hp) {
        if (before.state === 'mend') fight.mended++;
        else fight.healed += (now.hp - before.hp) / now.maxHp;
      }
      if (now.state === before.state) continue;
      if (now.state === 'swallow') fight.eaten++;
      if (now.state === 'reel') fight.dropped++;
      if (now.state === 'torn') fight.torn++;
      if (before.state === 'lay') fight.laid++;
      if (now.state === 'charge') fight.charges++;
      if (now.state === 'skid') fight.caught++;
      if (now.state === 'stuck' && w.enemies.some((e) => e.hurt > 0 && w.defOf(e).family === 'awakened'))
        fight.crashed++;
    }
  };
}
