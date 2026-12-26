/**
 * The numbers of the game as a whole; those of a crop or an enemy are in its own file, under content/. Times are in
 * ticks, except where it says otherwise.
 */
export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
export const sec = (s: number): number => Math.round(s * TICK_RATE);

export const MAX_PLAYERS = 4;

/** El caparazón: elipse caminable centrada en (0,0). Unidades = píxeles lógicos. */
export const ARENA_RX = 300;
export const ARENA_RY = 172;
export const HEART_RADIUS = 15;
/** Punto donde se alimenta a la bestia (junto a la cabeza). */
export const MOUTH = { x: 262, y: 0, r: 34 } as const;

export const PLAYER = {
  speed: 96,
  radius: 5,
  hp: 100,
  dashSpeed: 270,
  dashTicks: 6,
  dashCooldown: 27,
  dashInvuln: 9,
  fireCooldown: 8,
  useCooldown: 15,
  interactCooldown: 6,
  interactRange: 22,
  hurtInvuln: 12,
  reviveTicks: sec(2.5),
  reviveRange: 24,
  /** Sin ayuda te levantas solo, pero la bestia lo paga. */
  selfReviveTicks: sec(9),
  selfReviveBeastCost: 20,
  dayRegenPerSec: 3,
} as const;

export const BEAST = {
  hp: 240,
  foodMax: 100,
  foodStart: 65,
  foodPerSec: 0.7,
  starvingHpPerSec: 2,
  /** Por encima de esto camina más rápido. */
  wellFed: 70,
  wellFedSpeed: 1.35,
  journey: 430,
} as const;

export const DAY_TICKS = sec(60);
export const NIGHT_TICKS = sec(45);
export const NIGHT = { base: 8, perDay: 11, perExtraPlayer: 1.3 };

export const PEBBLE = { damage: 10, speed: 320, life: 20, radius: 3 } as const;

/** Una planta inquieta rinde el doble; matarla despierta, el triple. */
export const RESTLESS_MULT = 2;
export const AWAKENED_MULT = 3;
/** How often a dead parasite leaves a crop. */
export const LOOT_CHANCE = 0.25;

/** Cuatro bancales de 3x2 alrededor del corazón. */
export const PLOTS: readonly { x: number; y: number }[] = (() => {
  const out: { x: number; y: number }[] = [];
  for (const [cx, cy] of [
    [-112, -74],
    [104, -74],
    [-112, 74],
    [104, 74],
  ])
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) out.push({ x: cx + (c - 1) * 24, y: cy + (r - 0.5) * 24 });
  return out;
})();

export const Stage = { Empty: 0, Dry: 1, Growing: 2, Ripe: 3, Restless: 4 } as const;

export const MAX_ENEMIES = 48;
