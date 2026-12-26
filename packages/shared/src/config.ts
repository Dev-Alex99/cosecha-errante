/** Todos los números de equilibrio viven aquí. Los tiempos están en ticks salvo que se indique. */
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

export const Crop = { Corn: 0, Chili: 1, Pumpkin: 2 } as const;
export type CropKind = 0 | 1 | 2;
export const CROP_COUNT = 3;

export interface CropDef {
  name: string;
  grow: number;
  ripe: number;
  restless: number;
  yield: number;
  food: number;
  weapon: string;
}

export const CROPS: readonly CropDef[] = [
  { name: 'Maíz', grow: sec(13), ripe: sec(14), restless: sec(6), yield: 3, food: 5, weapon: 'Ráfaga' },
  { name: 'Chile', grow: sec(17), ripe: sec(12), restless: sec(6), yield: 2, food: 7, weapon: 'Llamarada' },
  { name: 'Calabaza', grow: sec(24), ripe: sec(11), restless: sec(6), yield: 1, food: 17, weapon: 'Bomba' },
];
/** Una planta inquieta rinde el doble; matarla despierta, el triple. */
export const RESTLESS_MULT = 2;
export const AWAKENED_MULT = 3;

export const CORN_SHOT = { pellets: 6, spread: 0.42, damage: 11, speed: 380, life: 15 } as const;
export const CHILI_CONE = { range: 96, halfAngle: 0.5, damage: 26, burnTicks: sec(2), burnPerSec: 9 } as const;
export const BOMB = { range: 170, radius: 48, damage: 70, flight: 16 } as const;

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

export const EnemyKind = { Tick: 0, Wasp: 1, Locust: 2, Corn: 3, Chili: 4, Pumpkin: 5 } as const;

export interface EnemyDef {
  name: string;
  hp: number;
  speed: number;
  radius: number;
  damage: number;
  cost: number;
}

export const ENEMIES: readonly EnemyDef[] = [
  { name: 'Garrapata', hp: 30, speed: 44, radius: 7, damage: 8, cost: 1 },
  { name: 'Avispa', hp: 20, speed: 62, radius: 6, damage: 9, cost: 2 },
  { name: 'Langosta', hp: 20, speed: 70, radius: 6, damage: 6, cost: 1.5 },
  { name: 'Maíz despierto', hp: 60, speed: 40, radius: 8, damage: 8, cost: 0 },
  { name: 'Chile despierto', hp: 60, speed: 58, radius: 7, damage: 18, cost: 0 },
  { name: 'Calabaza despierta', hp: 130, speed: 32, radius: 12, damage: 26, cost: 0 },
];
export const MAX_ENEMIES = 48;
export const SLAM_RADIUS = 46;
