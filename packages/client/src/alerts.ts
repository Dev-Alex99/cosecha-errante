import {
  Biome,
  BIOMES,
  CHILI_CONE,
  CROPS,
  ENEMIES,
  EnemyKind,
  Ev,
  Leg,
  PICKUP,
  Phase,
  SAP,
  STRETCHES,
  Stage,
  TICK_RATE,
  isStop,
  roomIn,
  sec,
  unitsOf,
  type BiomeId,
  type CropKind,
  type EnemyView,
  type GameEvent,
  type PlayerStats,
  type PlayerView,
  type PlotView,
  type Seeds,
  type Snapshot,
  isLastNight,
  WILD,
} from '@ce/shared';
import type { News } from './entities/pass.ts';
import { ENEMY_CARDS } from './entities/index.ts';
import { OPENERS, openersOf } from './entities/openers.ts';
import { TIMES } from './entities/upgrades/good-hand.ts';
import { inShort, keyName, withName } from './input.ts';
import { once } from './once.ts';
import { hasPlayer, touches, type Area, type Scenery } from './sight.ts';

// What the rules ask the player to notice, in words.

const loosePlants = once((enemies: Snapshot['enemies']) => {
  let loose = 0,
    name = '';
  for (const { kind, state } of enemies.values()) {
    const def = ENEMIES[kind];
    if (!ENEMY_CARDS[kind].alarms?.[state] || def.family !== 'awakened') continue;
    loose++;
    name = CROPS[def.crop].name;
  }
  if (loose === 0) return '';
  return loose === 1 ? `¡${name} va al corazón!` : `¡${loose} plantas van al corazón!`;
});
/** Names the plant that nobody attends, or says how many. Whoever lies on the ground is not asked to go. Empty if there are none. */
export function alarmText(
  { phase, enemies }: Pick<Snapshot, 'phase' | 'enemies'>,
  me?: Pick<PlayerView, 'downed'>,
): string {
  const loose = phase === Phase.Playing ? loosePlants(enemies) : '';
  return loose && !me?.downed ? `${loose} Acércate` : loose;
}

/** From how far the heart is not seen well, in units, and for how many ticks after a bite it is said. */
const FAR = 150,
  BITTEN = sec(2.5);
/** That it is being bitten, for whoever is not there to see it. `at`: the tick of the last bite. */
export const bittenText = (
  { phase, tick }: Pick<Snapshot, 'phase' | 'tick'>,
  me: Pick<PlayerView, 'x' | 'y'> | undefined,
  at: number,
): string =>
  phase === Phase.Playing && tick - at < BITTEN && me && Math.hypot(me.x, me.y) > FAR ? '¡Muerden el corazón!' : '';

/** Ticks that a level takes to be seen once somebody has handed over what it needed. */
const RISES = sec(4);
/** Whether somebody is building at the village: nothing may cover what it does. `at`: the tick of what was last handed over. */
export const isBuilding = ({ tick }: Pick<Snapshot, 'tick'>, at: number): boolean => tick - at < RISES;

/** How many heaps there are on the ground that will run out, or that will not: what a boss left. */
export function heapsOf(pickups: Snapshot['pickups'], stays: boolean): number {
  let heaps = 0;
  for (const heap of pickups.values()) if (heap.stays === stays) heaps++;
  return heaps;
}

/**
 * Whether something that will be lost does not fit in the store: a harvest of that many units within reach, or what is
 * already on the ground. A full store is not news by itself: every game starts with one.
 */
export const isTight = (
  stock: readonly number[],
  barn: number,
  pickups: Snapshot['pickups'],
  harvest: number,
): boolean => harvest > roomIn(stock, barn) || (roomIn(stock, barn) === 0 && heapsOf(pickups, false) > 0);

/** Whether what a boss left does not fit in the store. */
export const isLeft = ({ stock, pickups }: Pick<Snapshot, 'stock' | 'pickups'>, barn: number): boolean =>
  roomIn(stock, barn) === 0 && heapsOf(pickups, true) > 0;

/** With a full store: what a boss left is in no hurry. */
const WAITS = ' · lo que dejó el jefe espera en el suelo';

/** `barn`: the room that is not taken by what is under the ice. `waits`: what a boss left does not fit. */
export function storeText(
  stock: readonly number[],
  barn: number,
  tight: boolean,
  iced: readonly number[] = [],
  waits = false,
): string {
  let ice = 0;
  for (const units of iced) ice += units;
  const frozen = ice > 0 ? ` · ${ice} en el hielo` : '';
  const falls = ` · lo que no cabe cae al suelo y dura ${PICKUP.life / TICK_RATE} s`,
    more = tight ? inShort(' · lo demás, al suelo', falls) : waits ? inShort('', WAITS) : '';
  return `Almacén ${barn + ice - roomIn(stock, barn)}/${barn + ice}${frozen}${more}`;
}

/** What a harvest leaves on the ground, or nothing if it all fits. */
export function spillText(units: number, stock: readonly number[], barn: number): string {
  const room = roomIn(stock, barn);
  if (units <= room) return '';
  return room === 0
    ? inShort(' · no cabe', ' · al suelo: no cabe')
    : inShort(` · caben ${room}`, ` · caben ${room} de ${units}`);
}

/** Next to a plot, with that crop in the hand and for whoever has those statistics. `units`: what its harvest gives. */
export function plotText(
  plot: Pick<PlotView, 'stage' | 'crop' | 'frozen' | 'wild'>,
  stock: readonly number[],
  inHand: string,
  stats: PlayerStats,
  barn: number,
  units = unitsOf(plot, stats),
): string {
  const { name, restless } = CROPS[plot.crop],
    crop = name.toLowerCase();
  if (plot.frozen) return withName('interact', `Deshelar ${plot.stage === Stage.Empty ? 'la tierra' : crop}`);
  if (plot.stage === Stage.Empty) return withName('interact', `Plantar ${inHand}`);
  if (plot.stage === Stage.Dry) {
    const lasts = Math.round((restless * stats.patience) / TICK_RATE);
    return withName('interact', `Regar ${crop}${stats.patience > 1 ? `: inquieta ${lasts} s` : ''}`);
  }
  const { restlessYield } = stats,
    what =
      plot.stage === Stage.Restless
        ? `¡Arrancar ${inShort('', `${crop} `)}ya! (${TIMES[restlessYield]}${plot.wild ? ` y ${WILD.more} más` : ''})`
        : `Cosechar ${crop}`;
  return withName('interact', `${what}${spillText(units, stock, barn)}`);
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
export const withKey = (next: boolean, text: string): string => (next ? withName('upgrade', text) : text);

/** Below the store: what the team has, or that this player has something to choose. Empty until there is any, and once it opens nothing more. */
export function sapText({ sap, waiting }: { sap: number; waiting: number }, next: boolean): string {
  if (waiting > 0) return withKey(next, `Elige una mejora${waiting > 1 ? ` (${waiting})` : ''}`);
  const all = sapLeft(sap);
  return all && `Savia ${all}`;
}
/** What there is of it and what opens the next choice. Empty before the first one, and when nothing else opens. */
export function sapLeft(sap: number): string {
  const more = SAP.opens.find((amount) => amount > sap);
  return sap === 0 || more === undefined ? '' : `${sap}/${more}`;
}

/** It teaches, and there is no hurry to read it: see `hintUnder`. */
const NEST_TIP = 'Nido: ábrelo con ';
export const isNestTip = (hint: string): boolean => hint.startsWith(NEST_TIP);
/** Next to a nest by day. Nearly everything bounces off it, and nothing else on the screen would say what does not. */
export function nestText(
  { night, enemies }: Pick<Snapshot, 'night' | 'enemies'>,
  stock: readonly number[],
  at: { x: number; y: number },
  crop: CropKind,
  seeds: Seeds,
): string {
  if (night) return '';
  let near = false;
  for (const e of enemies.values())
    if (e.kind === EnemyKind.Nest && e.state === 'shut' && Math.hypot(e.x - at.x, e.y - at.y) < CHILI_CONE.range)
      near = true;
  if (!near) return '';
  if (!OPENERS.includes(crop) || stock[crop] === 0) return NEST_TIP + openersOf(seeds);
  return withName('use', `Abrir el nido con ${CROPS[crop].name.toLowerCase()}`);
}

/** How far they got, once it is lost. */
export function lostText(s: Pick<Snapshot, 'leg' | 'progress' | 'day'> | null, solo: boolean, stretch = 0): string {
  const got = `${solo ? 'Llegaste' : 'Llegaron'} a la etapa ${stretch + 1} de ${STRETCHES}`;
  if (!s) return '';
  if (isLastNight(s.leg))
    return `${got}, y cayó en su última noche, la ${s.day}.${stretch === STRETCHES - 1 ? ' Faltó muy poco.' : ''}`;
  if (isStop(s)) return `${got}, y cayó junto al pueblo, el día ${s.day}.`;
  if (s.leg === Leg.Pass) return `${got} y hasta su paso, el día ${s.day}. Faltaba la última noche.`;
  return `${got} y al ${Math.round(s.progress * 100)}% de su camino, el día ${s.day}.`;
}

const firstBoss = once((enemies: Snapshot['enemies']): EnemyView | null => {
  for (const e of enemies.values()) if (ENEMIES[e.kind].family === 'boss') return e;
  return null;
});
/** Whoever has to fall before the last night ends. With several, the first one that came. */
export const bossOf = ({ enemies }: Pick<Snapshot, 'enemies'>): EnemyView | null => firstBoss(enemies);

/** From the eyes of a boss to the top of its head, with its horns, and down to its mouth and to each side. */
const HEAD = { up: 34, down: 18, half: 16 } as const;
/** Where its head starts. */
export const topOf = ({ kind, y }: Pick<EnemyView, 'kind' | 'y'>): number => {
  const { feet = 0, eyes } = ENEMY_CARDS[kind];
  return y + feet - (eyes?.up ?? 0) - HEAD.up;
};
/** Whether that part of the world has a player, or the head of the boss, to whichever side it looks. */
export function hasHead(a: Area, scenery: Scenery): boolean {
  if (hasPlayer(a, scenery)) return true;
  const boss = bossOf(scenery.b);
  if (!boss) return false;
  const { eyes } = ENEMY_CARDS[boss.kind];
  return touches(a, boss.x, topOf(boss), (eyes?.ahead ?? 0) + HEAD.half, 0, HEAD.up + HEAD.down);
}

/** The last night does not end with the clock but when its boss falls: how much of it is done. Eating takes it back. */
export const beaten = (s: Pick<Snapshot, 'enemies' | 'clock'>): number => 1 - (bossOf(s)?.hp ?? 1 - s.clock);

/** What there is until the sun comes up or goes down, and what that means. `left`: in seconds. `last`: there is no other stretch. */
export function clockText({ phase, leg, food, night, day, enemies }: Snapshot, left: number, last = false): string {
  if (phase === Phase.Won) return '¡Amaneció!';
  if (food <= 0 && leg === Leg.Road) return '¡La bestia no camina: tiene hambre!';
  // What is left matters more than ever: the bar of the food already says the rest.
  if (isLastNight(leg)) {
    const boss = bossOf({ enemies }),
      words = boss && ENEMY_CARDS[boss.kind].words,
      name = words?.name;
    // The sun is coming up, or so it seems.
    if (leg === Leg.Return && !boss) return 'Última noche · ¡amanece!';
    // The night should be over: from then on, each of its bites is worse than the last.
    const until = !name
      ? `${last ? 'ganas' : 'amanece'} en ${left}s`
      : left > 0
        ? `amanece cuando caiga ${name}`
        : `¡${name} muerde cada vez más fuerte!`;
    return `${food > 0 ? 'Última noche' : '¡Tiene hambre!'} · ${until}`;
  }
  if (food <= 0) return '¡La bestia tiene hambre!';
  if (leg === Leg.Descent) return 'La bestia baja al valle';
  if (leg === Leg.Village) return `En el pueblo · salimos en ${left}s`;
  if (leg === Leg.Pass && !night) return `En el paso · la última noche en ${left}s`;
  return `${night ? 'Noche' : 'Día'} ${day} · ${night ? 'amanece' : 'anochece'} en ${left}s`;
}

/** In which part of the journey the beast is, where it walks and what is another way there. */
export const biomeNews = (
  biome: BiomeId,
  stretch: number,
  rule = BIOMES[biome].rule ?? 'las plantas crecen como siempre',
): News => [`Etapa ${stretch + 1} de ${STRETCHES}: ${rule}`, 5, BIOMES[biome].name, true];
/** The first thing that is said of a journey. */
export const SETS_OFF = biomeNews(Biome.Forest, 0, 'alguien guarda el paso');

/**
 * What is said in large letters about something that happens, and for how many seconds. `offered`: whether there is
 * something to choose for the shell, which one day has it all.
 */
export function newsOf({ type, a }: GameEvent, night: boolean, offered: boolean): News | null {
  if (type === Ev.Night) return ['Vienen por el calor de la bestia', 2.4, `Noche ${a}`];
  if (type === Ev.Dawn)
    return [
      `La bestia sigue en pie${offered ? `: mejora su caparazón con ${keyName('upgrade')}` : ''}`,
      3.5,
      `Día ${a}`,
    ];
  if (type === Ev.Awaken) return [`¡${CROPS[a].name} despierta!`, 1.6, '', false, true];
  // At nightfall all of them open, and the night already has its own.
  if (type === Ev.Kill && a === EnemyKind.Nest && !night) return ['¡Nido abierto! Estos ya no vendrán de noche', 2];
  return null;
}
