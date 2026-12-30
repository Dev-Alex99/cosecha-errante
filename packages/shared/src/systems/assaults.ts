import { LAST_NIGHT, MAX_ENEMIES, NESTS, forTeam } from '../config.ts';
import { PARASITES, type ParasiteKind } from '../content/index.ts';
import { Ev } from '../entities.ts';
import type { World } from '../world.ts';
import { atEdge, isNest, parasiteFor, tonight, type Wave } from './spawns.ts';

/** Those of the last night: `LAST_NIGHT` says when they come and how big they are. */
export interface Assault {
  /** How many there have been, this one too. */
  count: number;
  /** What must be left of the budget for the next ones. */
  reserve: number;
  leads: ParasiteKind;
  /** Angles of the middle of each one. */
  fronts: number[];
  /** Tick of the night at which all of them should have come. */
  ends: number;
}

/** What comes over the edge the last night, times that of any other night like it. */
const lastNight = (w: World, byTeam: readonly (readonly number[])[]): number =>
  forTeam(byTeam[w.difficulty], w.activePlayers()) * (1 + LAST_NIGHT.late * Math.max(0, w.day - LAST_NIGHT.expected));

const isComing = ({ budget }: Wave, { reserve }: Assault): boolean => budget > reserve;

function isClear(w: World): boolean {
  const { length } = w.enemies.filter((e) => !isNest(e));
  return length <= LAST_NIGHT.clear * w.activePlayers();
}

/** The next assault says where it will come from. */
function announce(w: World, wave: Wave): void {
  const { assaults, fronts, around: every, warns, lasts, planned, more } = LAST_NIGHT;
  const count = wave.assault?.count ?? 0,
    extra = count + 1 - assaults.length;
  if (count === 0) wave.budget *= lastNight(w, planned);
  if (extra > 0) wave.budget += extra * tonight(w, wave) * (1 - NESTS.share) * lastNight(w, more);
  // Those that nobody planned are by turns like the last two.
  const { leads, around, part } = assaults[extra > 0 ? assaults.length - 1 - (extra % 2) : count];
  const left = extra > 0 ? part : assaults.slice(count).reduce((sum, a) => sum + a.part, 0);
  const sides = around ? every : Math.round(forTeam(fronts, w.activePlayers())),
    turn = w.random();
  wave.assault = {
    count: count + 1,
    reserve: wave.budget * (1 - part / left),
    leads,
    fronts: Array.from({ length: sides }, (_, i) => (turn + i / sides) * Math.PI * 2),
    ends: w.clock + warns + lasts,
  };
  // This tick already counts one.
  wave.timer = warns + 1;
  for (const { x, y } of wave.assault.fronts.map(atEdge)) w.emit(Ev.Assault, x, y, leads);
}

export function stepAssaults(w: World, wave: Wave): void {
  const { assaults, warns, until, led, width } = LAST_NIGHT;
  const count = wave.assault?.count ?? 0;
  const isDue = count < assaults.length && w.clock >= assaults[count].at - warns;
  const isOut = wave.assault !== null && wave.timer <= 0 && !isComing(wave, wave.assault);
  if (w.clock < until && (isDue || (isOut && isClear(w)))) announce(w, wave);
  const { assault } = wave;
  if (!assault) return;
  // With the shell full they wait at the edge.
  for (wave.timer--; wave.timer <= 0 && isComing(wave, assault) && w.enemies.length < MAX_ENEMIES;) {
    const kind = w.random() < led ? assault.leads : parasiteFor(w.day, w.random()).kind;
    const { cost } = PARASITES.find((parasite) => parasite.kind === kind)!.def;
    wave.timer += (Math.max(1, assault.ends - w.clock) / (wave.budget - assault.reserve)) * cost;
    wave.budget -= cost;
    const front = assault.fronts[Math.floor(w.random() * assault.fronts.length)];
    const { x, y } = atEdge(front + (w.random() * 2 - 1) * width);
    w.spawnEnemy(kind, x, y);
  }
}
