import { ARENA_RX, BEAST, DAY_TICKS, LAST_NIGHT, STOP, STRETCHES } from '../config.ts';
import { Biome, type BiomeId } from '../content/index.ts';
import { Leg } from '../entities.ts';
import { isLastStretch, isStop } from '../journey.ts';
import { clampToArena } from '../movement.ts';
import { biomeOn } from './biomes.ts';
import { rememberStretch } from '../feats.ts';
import { withRelic } from '../village.ts';
import type { World } from '../world.ts';

/** All the passes go down to the same valley, and it is a forest. */
export const VALLEY: BiomeId = Biome.Forest;

/**
 * Those of the whole journey, one for each stretch. The seed gives them their order, and where the team chose to go from
 * the first village changes places with what was going to be there.
 */
export function landsOf({ route, seed, turn }: Pick<World, 'route' | 'seed' | 'turn'>): BiomeId[] {
  const lands = Array.from({ length: STRETCHES }, (_, n) => biomeOn(route, seed, n)),
    at = turn === null ? -1 : lands.indexOf(turn, 1);
  if (at > 0) [lands[1], lands[at]] = [lands[at], lands[1]];
  return lands;
}

/** Where the team can go from this village, first where the seed says. None without a lookout, or with a single one left. */
export function roadsOf(w: World): BiomeId[] {
  if (w.leg !== Leg.Village || w.shell().roads === 0) return [];
  const left = [...new Set(landsOf(w).slice(w.stretch + 1))];
  return left.length > 1 ? left : [];
}

/** The one with the most votes, of those who are there. With as many for each one, or with none, what the seed says. */
function chosen(w: World): BiomeId | null {
  const roads = roadsOf(w),
    votes = roads.map((id) => [...w.players.values()].filter(({ absent, road }) => !absent && road === id).length);
  return roads.at(votes.indexOf(Math.max(...votes))) ?? null;
}

/** The lands of the journey as they would be if the beast left the village now. */
export const landsNow = (w: World): BiomeId[] => landsOf({ route: w.route, seed: w.seed, turn: chosen(w) ?? w.turn });

/** Where the beast goes from where it is. Null in the last stretch. */
export const biomeAhead = (w: World): BiomeId | null => {
  if (isLastStretch(w)) return null;
  return isStop(w) ? landsNow(w)[w.stretch + 1] : VALLEY;
};

/** The last night is over: its boss leaves a relic, and the journey ends or goes down to the village. */
export function outlive(w: World): void {
  w.village = withRelic(w.village, w.biome);
  rememberStretch(w, isLastStretch(w));
  // Those who have just died are already told: the light finds only the rest.
  w.enemies = w.enemies.filter(({ hp }) => hp > 0);
}

export function goDown(w: World): void {
  w.leg = Leg.Descent;
  w.distance = 0;
  w.overtime = 0;
  w.biome = VALLEY;
  w.beastHp += (BEAST.hp - w.beastHp) * BEAST.rests;
}

/** Another tick of the one that is counting, or none if it is not true any more. */
const countDown = (isTrue: boolean, left: number, from: number): number => (isTrue ? (left || from + 1) - 1 : 0);

/**
 * The day of the village goes on. Whoever is away does not count, and nobody goes before the team has chosen. What the
 * clock jumps because of those who are ready it goes back if they think better of it: the day ends when it always does, or
 * sooner.
 */
export function stepStop(w: World): void {
  if (w.leg === Leg.Descent && w.clock >= STOP.arrives) w.leg = Leg.Village;
  if (w.leg !== Leg.Village || w.choice.length > 0) return;
  const here = [...w.players.values()].filter(({ absent }) => !absent),
    ready = here.filter((p) => p.ready).length;
  const { hurry } = w;
  hurry.most = countDown(ready > here.length / 2, hurry.most, STOP.most);
  hurry.all = countDown(ready > 0 && ready === here.length, hurry.all, STOP.all);
  const clock = w.clock - hurry.jumped,
    ends = [hurry.most, hurry.all].map((left) => (left > 0 ? DAY_TICKS - left : clock));
  w.clock = Math.max(clock, ...ends);
  hurry.jumped = w.clock - clock;
}

/** Tomorrow the beast walks in another land, with all that it had. */
export function setOff(w: World): void {
  w.turn = chosen(w) ?? w.turn;
  w.stretch++;
  w.since = w.day + 1;
  w.leg = Leg.Road;
  w.hurry = { most: 0, all: 0, jumped: 0 };
  w.pickups = w.pickups.filter(({ stays }) => !stays);
  w.biome = landsOf(w)[w.stretch];
  for (const p of w.players.values()) {
    p.ready = false;
    p.road = null;
    // Whoever was still in the village comes back on its neck.
    clampToArena(p.mover, NECK);
  }
}
/** Units from the edge of the shell. */
const NECK = ARENA_RX / 10;

/** The light of the dawn after a last night, true or false, is still going over the shell, and the game goes on under it. */
export const isSunrise = (w: World): boolean =>
  (w.leg === Leg.Descent || w.leg === Leg.Return) && w.clock <= LAST_NIGHT.sunrise.from + LAST_NIGHT.sunrise.lasts;
