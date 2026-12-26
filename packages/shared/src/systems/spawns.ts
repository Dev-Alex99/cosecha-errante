import { ARENA_RX, ARENA_RY, DAY_TICKS, NIGHT, NIGHT_TICKS, forTeam, sec, type Difficulty } from '../config.ts';
import { BOSSES, PARASITES, type EnemyKind } from '../content/index.ts';
import { Ev } from '../entities.ts';
import type { World } from '../world.ts';

/** What is left to come this night. */
export interface Wave {
  budget: number;
  timer: number;
}

export function stepClock(w: World, wave: Wave): void {
  w.clock++;
  if (w.clock < (w.night ? NIGHT_TICKS : DAY_TICKS)) return;
  w.clock = 0;
  w.night = !w.night;
  if (w.night) {
    wave.budget = nightBudget(w.day, w.activePlayers(), w.difficulty);
    wave.timer = 0;
    w.emit(Ev.Night, 0, 0, w.day);
    for (const { kind, def } of BOSSES) if (def.night === w.day) comeIn(w, kind, true);
  } else {
    w.day++;
    w.emit(Ev.Dawn, 0, 0, w.day);
  }
}

export function stepSpawns(w: World, wave: Wave): void {
  if (wave.budget <= 0 || --wave.timer > 0) return;
  // Reparte el presupuesto en oleadas durante el primer 70% de la noche.
  const left = Math.max(1, NIGHT_TICKS * 0.7 - w.clock);
  wave.timer = Math.max(8, Math.min(sec(3), left / wave.budget));
  const { kind, def } = parasiteFor(w.day, w.random());
  wave.budget -= def.cost;
  comeIn(w, kind);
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

/** Presupuesto de enemigos de cada noche. */
export function nightBudget(day: number, players: number, difficulty: Difficulty): number {
  return (NIGHT.base + day * NIGHT.perDay) * forTeam(NIGHT.byPlayers, players) * NIGHT.byDifficulty[difficulty];
}
