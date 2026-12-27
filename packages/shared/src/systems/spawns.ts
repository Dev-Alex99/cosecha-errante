import { ARENA_RX, ARENA_RY, DAY_TICKS, NESTS, NIGHT, NIGHT_TICKS, forTeam, sec, type Difficulty } from '../config.ts';
import { BOSSES, Nest, PARASITES, type EnemyKind } from '../content/index.ts';
import { Ev, type Enemy } from '../entities.ts';
import type { World } from '../world.ts';

export interface Wave {
  /** What is left to come this night over the edge. */
  budget: number;
  timer: number;
  /** Ticks that the players have been there this day, all together. */
  worked: number;
}

export function stepClock(w: World, wave: Wave): void {
  w.clock++;
  if (!w.night) wave.worked += w.activePlayers();
  if (w.clock < (w.night ? NIGHT_TICKS : DAY_TICKS)) return;
  w.clock = 0;
  w.night = !w.night;
  if (w.night) {
    wave.budget = waveBudget(w, wave);
    wave.timer = 0;
    w.emit(Ev.Night, 0, 0, w.day);
    for (const { kind, def } of BOSSES) if (def.night === w.day) comeIn(w, kind, true);
  } else {
    w.day++;
    wave.worked = 0;
    layNests(w);
    w.emit(Ev.Dawn, 0, 0, w.day);
  }
}

export function stepSpawns(w: World, wave: Wave): void {
  if (wave.budget <= 0 || --wave.timer > 0) return;
  wave.timer = Math.min(sec(3), pace(w, wave.budget, NIGHT_TICKS * 0.7));
  const { kind, def } = parasiteFor(w.day, w.random());
  wave.budget -= def.cost;
  comeIn(w, kind);
}

/** Ticks until the next one, so that they come little by little until that tick of the night. */
function pace(w: World, budget: number, until: number): number {
  return Math.max(8, Math.max(1, until - w.clock) / budget);
}

export function layNests(w: World): void {
  const players = w.activePlayers(),
    count = Math.max(1, players),
    brood = (nightBudget(w.day, players, w.difficulty) * NESTS.share) / count,
    turn = w.random();
  for (let i = 0; i < count; i++) {
    const a = ((i + turn) / count) * Math.PI * 2;
    const [x, y] = [Math.cos(a) * ARENA_RX * NESTS.ring, Math.sin(a) * ARENA_RY * NESTS.ring];
    w.spawnEnemy(Nest.Nest, x, y, true)!.brood = brood;
  }
}

export function hatch(w: World, nest: Enemy): void {
  const { kind, def } = parasiteFor(w.day, w.random());
  // When less than a whole one is left, it comes that often.
  const comes = w.random() * def.cost < nest.brood;
  nest.cooldown = w.night ? Math.min(NESTS.everyAtNight, Math.round(pace(w, nest.brood, NESTS.empty))) : NESTS.every;
  nest.brood -= def.cost;
  if (nest.brood <= 0) nest.hp = 0;
  // Never two in the same place: nothing would separate them.
  if (comes) w.spawnEnemy(kind, nest.x + w.random() * 8 - 4, nest.y + w.random() * 8 - 4);
}

/** Over the edge of the shell, from anywhere. */
function comeIn(w: World, kind: EnemyKind, force = false): void {
  const a = w.random() * Math.PI * 2;
  w.spawnEnemy(kind, Math.cos(a) * ARENA_RX, Math.sin(a) * ARENA_RY, force);
}

/** Who comes on that night for that draw, from 0 to 1: each one as often as its weight says. */
export function parasiteFor(night: number, draw: number): (typeof PARASITES)[number] {
  const coming = PARASITES.map((parasite) => {
    const { nights } = parasite.def;
    return { parasite, weight: nights[Math.min(night, nights.length) - 1] };
  }).filter(({ weight }) => weight > 0);
  let left = draw * coming.reduce((sum, { weight }) => sum + weight, 0);
  return (coming.find(({ weight }) => (left -= weight) <= 0) ?? coming[0]).parasite;
}

/** What comes over the edge this night: the rest is in the nests. */
export function waveBudget(w: World, { worked }: Wave): number {
  const night = (players: number): number => nightBudget(w.day, players, w.difficulty);
  const here = night(w.activePlayers()),
    gone = Math.max(0, night(worked / DAY_TICKS) - here);
  return (here + NIGHT.forTheGone * gone) * (1 - NESTS.share);
}

/** Presupuesto de enemigos de cada noche. */
export function nightBudget(day: number, players: number, difficulty: Difficulty): number {
  return (NIGHT.base + day * NIGHT.perDay) * forTeam(NIGHT.byTeam[difficulty], players);
}
