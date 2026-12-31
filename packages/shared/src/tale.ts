import type { BossKind, BuildingId } from './content/ids.ts';

// What is told of a journey when it ends. The server counts it (chronicle.ts) and it travels once, with the run: so whoever
// came in late, or lost the connection, sees the same as the others.

/** What takes life from the beast: having nothing to eat, whoever gets up without help, and who bites its heart. */
export type Culprit = 'hunger' | 'alone' | 'parasites' | 'plants' | BossKind;

export interface Harm {
  by: Culprit;
  night: boolean;
  life: number;
}

/** A day with its night. That of the village goes on with the one before it, which ended at its pass. */
export interface DayTale {
  day: number;
  /** In which part of the journey, from 0. */
  stretch: number;
  /** Plants pulled out when they were ripe, those that were already restless, and those that woke up. */
  harvested: number;
  saved: number;
  awakened: number;
  /** Units that were shot, that the beast ate and that the village got. */
  shot: number;
  fed: number;
  given: number;
  /** Enemies, without the nests. */
  killed: number;
  /** One for each culprit by day and by night. */
  harm: Harm[];
  /** Bosses that fell. */
  fell: BossKind[];
  /** Levels that were finished in the village, each one by its building. */
  built: BuildingId[];
}

/** What each player has done since they sat down: whoever takes the seat of another one starts from nothing. */
export type DeedName = 'raised' | 'saved' | 'fed' | 'given' | 'shot' | 'watered' | 'harvested' | 'planted';
export type Deeds = Record<DeedName, number>;

export interface Tale {
  days: DayTale[];
  /** Seconds that the beast ran because of what it ate, and life that it got back. */
  ran: number;
  healed: number;
  /** Of those who have a seat now. */
  players: { id: number; deeds: Deeds }[];
}

/** What took the most life from the beast in all the journey, and the day or the night in which it took the most. */
export interface Worst {
  by: Culprit;
  life: number;
  day: number;
  night: boolean;
}

/** Null if nothing did. */
export function worstOf({ days }: Pick<Tale, 'days'>): Worst | null {
  const all = new Map<Culprit, Worst & { most: number }>();
  for (const { day, harm } of days)
    for (const { by, night, life } of harm) {
      const one = all.get(by) ?? { by, life: 0, day, night, most: 0 };
      one.life += life;
      if (life > one.most) Object.assign(one, { day, night, most: life });
      all.set(by, one);
    }
  let worst: (Worst & { most: number }) | null = null;
  for (const one of all.values()) if (!worst || one.life > worst.life) worst = one;
  return worst && { by: worst.by, life: worst.life, day: worst.day, night: worst.night };
}

/** Something good that one of them did, and how many times. Without a deed, they had no time for any. */
export interface Mention {
  id: number;
  deed: DeedName | null;
  times: number;
}

/**
 * One for each player, and never the same for two of them. It is not a ranking: each one gets what they did more than the
 * others, as far as that can be for all at once. Alone there is nobody to tell apart, so there are none.
 */
export function mentionsOf({ players }: Pick<Tale, 'players'>): Mention[] {
  if (players.length < 2) return [];
  const total = (deed: DeedName): number => players.reduce((sum, { deeds }) => sum + deeds[deed], 0);
  // As they come: a list of them here would be one more file for the page, shared with whoever counts.
  const all = Object.keys(players[0].deeds) as DeedName[];
  const totals = all.map(total);
  let best: { worth: number; given: number[] } = { worth: -1, given: [] };
  const share = (i: number, taken: number[], worth: number): void => {
    if (i === players.length) {
      if (worth > best.worth) best = { worth, given: taken };
      return;
    }
    all.forEach((deed, d) => {
      const times = players[i].deeds[deed];
      if (times > 0 && !taken.includes(d)) share(i + 1, [...taken, d], worth + times / totals[d]);
    });
    // Better none than one that is not true, but only if there is no other way.
    share(i + 1, [...taken, -1], worth - 1);
  };
  share(0, [], players.length);
  return players.map(({ id, deeds }, i) => {
    const deed = all[best.given[i]] ?? null;
    return { id, deed, times: deed ? deeds[deed] : 0 };
  });
}
