import { LAST_NIGHT, MAX_ENEMIES, NESTS, forTeam } from '../config.ts';
import { PARASITES, type ParasiteKind } from '../content/index.ts';
import { Ev } from '../entities.ts';
import type { World } from '../world.ts';
import { atEdge, isNest, lastNight, parasiteFor, tonight, type Wave } from './spawns.ts';

/** Those of the last night: `LAST_NIGHT` says when they come and how big they are. */
export interface Assault {
  /** How many there have been, this one too. */
  count: number;
  /** What is left to come of it. Whoever joins or leaves changes the next one: this one has been told already. */
  coming: number;
  /** Ticks for each unit of what they cost. */
  pace: number;
  leads: ParasiteKind;
  /** Angles of the middle of each one. */
  fronts: number[];
}

function isClear(w: World): boolean {
  const { length } = w.enemies.filter((e) => !isNest(e));
  return length <= LAST_NIGHT.clear * w.activePlayers();
}

/** The next assault says where it will come from, if there is somebody to come. `cleared`: whether they asked for it. */
function announce(w: World, wave: Wave, cleared: boolean): void {
  const { assaults, fronts, around: every, warns, lasts, more } = LAST_NIGHT;
  let count = wave.assault?.count ?? 0;
  if (count < assaults.length && wave.budget <= 0) {
    // Those who left took with them all that was planned.
    if (!cleared) return;
    count = assaults.length;
  }
  const extra = count + 1 - assaults.length;
  // Those that nobody planned are by turns like the last two.
  const { leads, around, part } = assaults[extra > 0 ? assaults.length - 1 - (extra % 2) : count];
  const planned = extra > 0 ? part : assaults.slice(count).reduce((sum, a) => sum + a.part, 0);
  const due = Math.max(0, wave.budget) * (part / planned);
  wave.budget -= due;
  const coming =
    Math.max(0, wave.assault?.coming ?? 0) +
    due +
    Math.max(0, extra) * tonight(w, wave) * (1 - NESTS.share) * lastNight(w, more);
  const sides = around ? every : Math.round(forTeam(fronts, w.activePlayers())),
    turn = w.random();
  wave.assault = {
    count: count + 1,
    coming,
    pace: lasts / coming,
    leads,
    fronts: Array.from({ length: sides }, (_, i) => (turn + i / sides) * Math.PI * 2),
  };
  // This tick already counts one.
  wave.timer = warns + 1;
  for (const { x, y } of wave.assault.fronts.map(atEdge)) w.emit(Ev.Assault, x, y, leads);
}

export function stepAssaults(w: World, wave: Wave): void {
  const { assaults, warns, until, led, width } = LAST_NIGHT;
  const count = wave.assault?.count ?? 0;
  const isDue = count < assaults.length && w.clock >= assaults[count].at - warns;
  const isOut = wave.assault === null ? isDue : wave.timer <= 0 && wave.assault.coming <= 0;
  const cleared = isOut && isClear(w);
  // With the shell full nobody could come: it waits for some room, and then it warns.
  if (w.clock < until && w.enemies.length < MAX_ENEMIES && (isDue || cleared)) announce(w, wave, cleared);
  const { assault } = wave;
  if (!assault) return;
  wave.timer--;
  if (wave.timer > 0 || assault.coming <= 0) return;
  if (w.enemies.length >= MAX_ENEMIES) {
    // They wait at the edge, and when there is room they come one after another, not all that could have come.
    wave.timer = 1;
    return;
  }
  const kind = w.random() < led ? assault.leads : parasiteFor(w.day, w.random()).kind;
  const { cost } = PARASITES.find((parasite) => parasite.kind === kind)!.def;
  wave.timer += assault.pace * cost;
  assault.coming -= cost;
  const front = assault.fronts[Math.floor(w.random() * assault.fronts.length)];
  const { x, y } = atEdge(front + (w.random() * 2 - 1) * width);
  w.spawnEnemy(kind, x, y);
}
