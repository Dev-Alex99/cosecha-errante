import { DT } from './config.ts';
import { ENEMIES, type BossKind, type BuildingId, type EnemyKind } from './content/index.ts';
import type { Culprit, DayTale, DeedName, Deeds, Tale } from './tale.ts';
import type { World } from './world.ts';

const nothing = (): Deeds => ({ raised: 0, saved: 0, fed: 0, given: 0, shot: 0, watered: 0, harvested: 0, planted: 0 });

/** Those of a family bite as one: which tick it was says nothing. A boss is somebody. */
const culpritOf = (kind: EnemyKind): Culprit => {
  const { family } = ENEMIES[kind];
  if (family === 'boss') return kind as BossKind;
  return family === 'awakened' ? 'plants' : 'parasites';
};

/** What a journey keeps of its days when it waits for another day: see saved.ts. */
export type Past = Pick<Tale, 'days' | 'ran' | 'healed'>;

const copyOf = ({ days, ran, healed }: Past): Past => ({
  days: days.map((page) => ({
    ...page,
    harm: page.harm.map((one) => ({ ...one })),
    fell: [...page.fell],
    built: [...page.built],
  })),
  ran,
  healed,
});

/**
 * Writes down what the team does, for when the journey ends. Nothing of the game reads it, so it is not part of its state:
 * two games with a different one are still the same game.
 */
export class Chronicle {
  private past: Past = { days: [], ran: 0, healed: 0 };
  private readonly players = new Map<number, Tale['players'][number]>();

  /** The page of today, which is written from its first tick. */
  today({ day, stretch }: Pick<World, 'day' | 'stretch'>): DayTale {
    const last = this.past.days.at(-1);
    if (last?.day === day) return last;
    const page: DayTale = {
      day,
      stretch,
      harvested: 0,
      saved: 0,
      awakened: 0,
      falls: 0,
      shot: 0,
      fed: 0,
      given: 0,
      killed: 0,
      harm: [],
      fell: [],
      built: [],
    };
    this.past.days.push(page);
    return page;
  }

  /** Whoever sits down has done nothing yet, also where somebody else was. */
  sit(id: number): void {
    this.players.set(id, { id, deeds: nothing(), gone: false });
  }

  /** Whoever leaves once it has ended was still in it. */
  leave(id: number, hasEnded: boolean): void {
    const one = this.players.get(id);
    if (!hasEnded) this.players.delete(id);
    else if (one) one.gone = true;
  }

  did(id: number, deed: DeedName): void {
    const one = this.players.get(id);
    if (one) one.deeds[deed]++;
  }

  /** Nobody is told who it was. */
  fell(w: World): void {
    const today = this.today(w);
    if (today.falls !== undefined) today.falls++;
  }

  hurt(w: World, life: number, by: EnemyKind | 'hunger' | 'alone'): void {
    const { harm } = this.today(w),
      { night } = w,
      culprit = typeof by === 'number' ? culpritOf(by) : by;
    const before = harm.find((one) => one.by === culprit && one.night === night);
    if (before) before.life += life;
    else harm.push({ by: culprit, night, life });
  }

  killed(w: World, kind: EnemyKind): void {
    const { family } = ENEMIES[kind],
      today = this.today(w);
    if (family === 'nest') return;
    today.killed++;
    if (family === 'boss') today.fell.push(kind as BossKind);
  }

  built(w: World, id: BuildingId): void {
    this.today(w).built.push(id);
  }

  /** For a tick. */
  runs(): void {
    this.past.ran += DT;
  }
  heals(life: number): void {
    this.past.healed += life;
  }

  /** It goes on from there: another day, or a game that is played again. */
  goOn(past: Past): void {
    this.past = copyOf(past);
  }
  get before(): Past {
    return copyOf(this.past);
  }

  /** Life and seconds are told whole. */
  tell(): Tale {
    const { days, ran, healed } = this.past;
    return {
      days: days.map((page) => ({ ...page, harm: page.harm.map((one) => ({ ...one, life: Math.round(one.life) })) })),
      ran: Math.round(ran),
      healed: Math.round(healed),
      players: [...this.players.values()],
    };
  }
}
