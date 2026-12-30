import {
  BIOMES,
  CHILI_CONE,
  CROPS,
  Crop,
  ENEMIES,
  EnemyKind,
  Ev,
  Leg,
  PICKUP,
  Phase,
  SAP,
  Stage,
  TICK_RATE,
  roomIn,
  unitsOf,
  type BiomeId,
  type EnemyView,
  type GameEvent,
  type PlayerStats,
  type PlotView,
  type Snapshot,
} from '@ce/shared';
import type { News } from './entities/pass.ts';
import { ENEMY_CARDS } from './entities/index.ts';
import { TIMES } from './entities/upgrades/good-hand.ts';
import { keyName } from './input.ts';

// What the rules ask the player to notice, in words.

/** Names the plant that nobody attends, or says how many. Empty if there are none. */
export function alarmText({ phase, enemies }: Pick<Snapshot, 'phase' | 'enemies'>): string {
  if (phase !== Phase.Playing) return '';
  let loose = 0,
    name = '';
  for (const { kind, state } of enemies.values()) {
    const def = ENEMIES[kind];
    if (!ENEMY_CARDS[kind].alarms?.[state] || def.family !== 'awakened') continue;
    loose++;
    name = CROPS[def.crop].name;
  }
  if (loose === 0) return '';
  return loose === 1 ? `¡${name} va al corazón! Acércate` : `¡${loose} plantas van al corazón! Acércate`;
}

/**
 * Whether something does not fit in the store: a harvest of that many units within reach, or what is already on the
 * ground. A full store is not news by itself: every game starts with one.
 */
export const isTight = (stock: readonly number[], barn: number, onGround: number, harvest: number): boolean =>
  harvest > roomIn(stock, barn) || (onGround > 0 && roomIn(stock, barn) === 0);

export const storeText = (stock: readonly number[], barn: number, tight: boolean): string =>
  `Almacén ${barn - roomIn(stock, barn)}/${barn}${tight ? ` · lo que no cabe cae al suelo y dura ${PICKUP.life / TICK_RATE} s` : ''}`;

/** What a harvest leaves on the ground, or nothing if it all fits. */
export function spillText(units: number, stock: readonly number[], barn: number): string {
  const room = roomIn(stock, barn);
  if (units <= room) return '';
  return room === 0 ? ' · al suelo: no cabe' : ` · caben ${room} de ${units}`;
}

/** Next to a plot, with that crop in the hand and for whoever has those statistics. */
export function plotText(
  plot: Pick<PlotView, 'stage' | 'crop'>,
  stock: readonly number[],
  inHand: string,
  stats: PlayerStats,
  barn: number,
): string {
  const key = keyName('interact'),
    { name, restless } = CROPS[plot.crop],
    crop = name.toLowerCase();
  if (plot.stage === Stage.Empty) return `${key} · Plantar ${inHand}`;
  if (plot.stage === Stage.Dry) {
    const lasts = Math.round((restless * stats.patience) / TICK_RATE);
    return `${key} · Regar ${crop}${stats.patience > 1 ? `: inquieta ${lasts} s` : ''}`;
  }
  const { restlessYield } = stats,
    what = plot.stage === Stage.Restless ? `¡Arrancar ${crop} ya! (${TIMES[restlessYield]})` : `Cosechar ${crop}`;
  return `${key} · ${what}${spillText(unitsOf(plot, stats), stock, barn)}`;
}

/** For whoever sees the first one of the game: where it came from and what it is for. */
export const SAP_NEWS = `Las plantas despiertas dejan savia al morir. Con ${SAP.opens[0]}, cada uno elige una mejora`;
/** The first time that what the beast is given makes it content. */
export const CONTENT_NEWS = '¡Bestia contenta! Todo crece antes';
/** Something new waits. `first`: whoever sees it had no sap before, and nothing has said where it comes from. */
export const offerText = (first: boolean): string =>
  first
    ? `Las plantas despiertas dejan savia al morir: elige una mejora con ${keyName('upgrade')}`
    : `¡Savia! Elige una mejora con ${keyName('upgrade')}`;

/** Two things can wait at once, and the key is for one of them. `next`: whether it is this one. */
export const withKey = (next: boolean, text: string): string => (next ? `${keyName('upgrade')} · ${text}` : text);

/** Below the store: what the team has, or that this player has something to choose. Empty until there is any. */
export function sapText({ sap, waiting }: { sap: number; waiting: number }, next: boolean): string {
  if (waiting > 0) return withKey(next, `Elige una mejora${waiting > 1 ? ` (${waiting})` : ''}`);
  const more = SAP.opens.find((amount) => amount > sap);
  return sap === 0 ? '' : `Savia ${sap}${more === undefined ? '' : `/${more}`}`;
}

/** Next to a nest by day. Stones and corn bounce off it, and nothing else on the screen would say what does not. */
export function nestText(
  { night, enemies }: Pick<Snapshot, 'night' | 'enemies'>,
  stock: readonly number[],
  at: { x: number; y: number },
  crop: number,
): string {
  const near = [...enemies.values()].some(
    (e) => e.kind === EnemyKind.Nest && e.state === 'shut' && Math.hypot(e.x - at.x, e.y - at.y) < CHILI_CONE.range,
  );
  if (!near || night) return '';
  if (crop === Crop.Corn || stock[crop] === 0) return 'Nido: ábrelo con chile o calabaza';
  return `${keyName('use')} · Abrir el nido con ${CROPS[crop].name.toLowerCase()}`;
}

/** How far they got, once it is lost. */
export function lostText(s: Pick<Snapshot, 'leg' | 'progress' | 'day'> | null, solo: boolean): string {
  const got = solo ? 'Llegaste' : 'Llegaron';
  if (!s) return '';
  if (s.leg === Leg.LastNight) return `${got} al paso y cayó en la última noche, la ${s.day}. Faltó muy poco.`;
  if (s.leg === Leg.Pass) return `${got} al paso, el día ${s.day}. Faltaba la última noche.`;
  return `${got} al ${Math.round(s.progress * 100)}% del camino, día ${s.day}.`;
}

/** Whoever has to fall before the last night ends. */
export function bossOf({ enemies }: Pick<Snapshot, 'enemies'>): EnemyView | null {
  for (const e of enemies.values()) if (ENEMIES[e.kind].family === 'boss') return e;
  return null;
}

/** What is good to know of the Queen the first time that she does each thing. */
export const QUEEN_TIPS: Readonly<Partial<Record<string, string>>> = {
  eat: 'Comer la cura: un disparo de cultivo se lo quita de la boca, una piedra no',
  swallow: 'La Reina ha recuperado vida. Sin plantas maduras no tiene qué comer',
  dive: 'La Reina se esconde: vuelve a subir por otro lado',
  gape: '¡La Reina muerde el corazón!',
};

/** What there is until the sun comes up or goes down, and what that means. `left`: in seconds. */
export function clockText({ phase, leg, food, night, day, enemies }: Snapshot, left: number): string {
  if (phase === Phase.Won) return '¡Amaneció!';
  if (food <= 0 && leg === Leg.Road) return '¡La bestia no camina: tiene hambre!';
  // What is left matters more than ever: the bar of the food already says the rest.
  if (leg === Leg.LastNight) {
    const until = bossOf({ enemies }) ? 'amanece cuando caiga la Reina' : `ganas en ${left}s`;
    return `${food > 0 ? 'Última noche' : '¡Tiene hambre!'} · ${until}`;
  }
  if (food <= 0) return '¡La bestia tiene hambre!';
  if (leg === Leg.Pass && !night) return `En el paso · la última noche en ${left}s`;
  return `${night ? 'Noche' : 'Día'} ${day} · ${night ? 'amanece' : 'anochece'} en ${left}s`;
}

/** Where the beast walks that day and what is another way there. */
export const biomeNews = (biome: BiomeId, day: number): News => [
  `Día ${day}: ${BIOMES[biome].rule ?? 'las plantas crecen como siempre'}`,
  5,
  BIOMES[biome].name,
];

/**
 * What is said in large letters about something that happens, and for how many seconds. `offered`: whether there is
 * something to choose for the shell, which one day has it all.
 */
export function newsOf({ type, a }: GameEvent, night: boolean, offered: boolean): News | null {
  if (type === Ev.Night) return ['Vienen a por el calor de la bestia', 2.4, `Noche ${a}`];
  if (type === Ev.Dawn)
    return [
      `La bestia sigue en pie${offered ? `: mejora su caparazón con ${keyName('upgrade')}` : ''}`,
      3.5,
      `Día ${a}`,
    ];
  if (type === Ev.Awaken) return [`¡${CROPS[a].name} despierta!`, 1.6];
  // At nightfall all of them open, and the night already has its own.
  if (type === Ev.Kill && a === EnemyKind.Nest && !night) return ['¡Nido abierto! Estos ya no vendrán de noche', 2];
  return null;
}
