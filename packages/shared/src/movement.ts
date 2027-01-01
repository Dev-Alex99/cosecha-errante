import { ARENA_RX, ARENA_RY, DT, FOUNTAIN, HEART_RADIUS, HILL, PLAYER, WAY } from './config.ts';
import { BUILDINGS } from './content/buildings/index.ts';
import type { ShotBirth } from './content/defs.ts';
import { RUNS } from './content/guests/glutton.ts';
import type { CropKind } from './content/ids.ts';
import { BARROW } from './content/upgrades/barrow.ts';
import type { PlayerStats } from './stats.ts';
import { hypot } from './hypot.ts';

export const Btn = { Fire: 1, Use: 2, Dash: 4, Interact: 8 } as const;

/**
 * What the interact key has done since it went down: with `Fresh`, nothing yet. From afar each unit asks for a press of its
 * own: whoever holds it to water a row would empty the store without seeing it.
 */
export const Grip = { Open: 0, Fresh: 1, Used: 2 } as const;
export type Grip = (typeof Grip)[keyof typeof Grip];
/** With each input, before anything else. */
export const gripped = (before: Grip, buttons: number): Grip =>
  (buttons & Btn.Interact) === 0 ? Grip.Open : before === Grip.Open ? Grip.Fresh : before;

export interface PlayerInput {
  seq: number;
  /** Dirección -127..127 */
  mx: number;
  my: number;
  /** Punto del mundo al que apunta */
  ax: number;
  ay: number;
  buttons: number;
  crop: number;
}

/**
 * Parte del jugador que el cliente predice. Avanza una vez POR INPUT (no por tick),
 * para que cliente y servidor lleguen siempre al mismo resultado.
 */
export interface Mover {
  x: number;
  y: number;
  dashT: number;
  dashCd: number;
  dashX: number;
  dashY: number;
  fireCd: number;
  useCd: number;
  /** Ticks that they still run for, after eating: see `Meal`. */
  run: number;
  /** Ticks that they still push a loaded barrow, and the crop that is on top: see `reap` in farm.ts. */
  loadT: number;
  load: CropKind;
}

export const Did = { Fire: 1, Use: 2, Dash: 4 } as const;

export function createMover(x = 0, y = 40): Mover {
  return { x, y, dashT: 0, dashCd: 0, dashX: 0, dashY: 0, fireCd: 0, useCd: 0, run: 0, loadT: 0, load: 0 };
}

export function copyMover(from: Mover, to: Mover): void {
  to.x = from.x;
  to.y = from.y;
  to.dashT = from.dashT;
  to.dashCd = from.dashCd;
  to.dashX = from.dashX;
  to.dashY = from.dashY;
  to.fireCd = from.fireCd;
  to.useCd = from.useCd;
  to.run = from.run;
  to.loadT = from.loadT;
  to.load = from.load;
}

export function clampToArena(p: { x: number; y: number }, margin = 0): void {
  const rx = ARENA_RX - margin,
    ry = ARENA_RY - margin;
  const d = (p.x / rx) ** 2 + (p.y / ry) ** 2;
  if (d > 1) {
    const k = 1 / Math.sqrt(d);
    p.x *= k;
    p.y *= k;
  }
}

interface Point {
  readonly x: number;
  readonly y: number;
}
interface Oval extends Point {
  rx: number;
  ry: number;
}
/**
 * Where somebody who is out of that oval goes back into it, towards a point that is inside. The nearer it is, the sooner
 * whoever keeps walking against that edge slides along it, up to as high as the point.
 */
function backInto({ x, y, rx, ry }: Oval, inside: Point, p: Point): Point {
  const [x0, y0] = [(inside.x - x) / rx, (inside.y - y) / ry],
    [dx, dy] = [(p.x - inside.x) / rx, (p.y - inside.y) / ry];
  const far = dx * dx + dy * dy,
    along = x0 * dx + y0 * dy;
  const part = (Math.sqrt(along * along + far * (1 - x0 * x0 - y0 * y0)) - along) / far;
  return { x: inside.x + (p.x - inside.x) * part, y: inside.y + (p.y - inside.y) * part };
}

const WALLS = [FOUNTAIN, ...Object.values(BUILDINGS).flatMap(({ walls }) => walls ?? [])];
/** From the start of the way to the village to its end. */
const [WAY_X, WAY_Y] = [WAY.to.x - WAY.from.x, WAY.to.y - WAY.from.y];
const WAY_LONG = hypot(WAY_X, WAY_Y);
/** On the shell and on the hill, as far from its ends: whoever walks against the edge next to them goes that way. */
const BEFORE = { x: WAY.from.x - 100, y: WAY.from.y },
  BEYOND = { x: WAY.to.x + 100, y: WAY.to.y };
/** From the middle of the way to its side, at that part of it. */
export function halfWay(along: number): number {
  const { wider, long } = WAY.mouth;
  return WAY.side + wider * Math.max(0, 1 - (Math.min(along, 1 - along) * WAY_LONG) / long);
}

/**
 * The same with the beast lying beside the village: the shell, the way under its head and the hill, all in one, but for the
 * ground that the buildings stand on.
 */
export function clampToStop(p: { x: number; y: number }, margin = 0): void {
  for (const { left, right, top, bottom } of WALLS) {
    const [west, east, north, south] = [
      p.x - left + margin,
      right + margin - p.x,
      p.y - top + margin,
      bottom + margin - p.y,
    ];
    const least = Math.min(west, east, north, south);
    if (least <= 0) continue;
    if (least === south) p.y += south;
    else if (least === north) p.y -= north;
    else if (least === west) p.x -= west;
    else p.x += east;
  }
  const { x, y } = p;
  const shell = { x: 0, y: 0, rx: ARENA_RX - margin, ry: ARENA_RY - margin },
    hill = { ...HILL, rx: HILL.rx - margin, ry: HILL.ry - margin };
  for (const oval of [shell, hill]) if (((x - oval.x) / oval.rx) ** 2 + ((y - oval.y) / oval.ry) ** 2 <= 1) return;
  const part = ((x - WAY.from.x) * WAY_X + (y - WAY.from.y) * WAY_Y) / WAY_LONG ** 2,
    along = Math.max(0, Math.min(1, part));
  const [mx, my] = [WAY.from.x + WAY_X * along, WAY.from.y + WAY_Y * along];
  const off = hypot(x - mx, y - my),
    side = halfWay(along) - margin;
  if (off <= side) return;
  // The closest of the three edges.
  p.x = mx + ((x - mx) * side) / off;
  p.y = my + ((y - my) * side) / off;
  let least = off - side;
  for (const edge of [backInto(shell, BEFORE, { x, y }), backInto(hill, BEYOND, { x, y })]) {
    const d = hypot(edge.x - x, edge.y - y);
    if (d >= least) continue;
    least = d;
    p.x = edge.x;
    p.y = edge.y;
  }
}

/** Aplica un input y devuelve qué acciones arrancaron (bits de `Did`). `atVillage`: the beast lies beside it. */
export function stepMover(
  m: Mover,
  input: PlayerInput,
  stats: PlayerStats,
  canUse: boolean,
  atVillage: boolean,
): number {
  let did = 0;
  if (m.dashCd > 0) m.dashCd--;
  if (m.fireCd > 0) m.fireCd--;
  if (m.useCd > 0) m.useCd--;
  const pace = m.loadT > 0 ? BARROW.pace : 1;
  if (m.loadT > 0) m.loadT--;

  let dx = input.mx / 127,
    dy = input.my / 127;
  const len = hypot(dx, dy);
  if (len > 1) {
    dx /= len;
    dy /= len;
  }

  if (input.buttons & Btn.Dash && m.dashCd === 0 && len > 0.1) {
    const k = hypot(dx, dy);
    // Redondeado a i8 para que viaje por la red sin pérdida.
    m.dashX = Math.round((dx / k) * 127);
    m.dashY = Math.round((dy / k) * 127);
    m.dashT = stats.dashTicks;
    m.dashCd = stats.dashCooldown;
    did |= Did.Dash;
  }

  if (m.dashT > 0) {
    m.dashT--;
    m.x += (m.dashX / 127) * stats.dashSpeed * DT;
    m.y += (m.dashY / 127) * stats.dashSpeed * DT;
  } else {
    const speed = stats.speed * pace * (m.run > 0 ? RUNS : 1);
    m.x += dx * speed * DT;
    m.y += dy * speed * DT;
  }
  if (m.run > 0) m.run--;

  const h = hypot(m.x, m.y),
    min = HEART_RADIUS + PLAYER.radius;
  if (h < min) {
    if (h < 0.01) m.y = min;
    else {
      m.x *= min / h;
      m.y *= min / h;
    }
  }
  if (atVillage) clampToStop(m, PLAYER.radius);
  else clampToArena(m, PLAYER.radius);

  if (input.buttons & Btn.Fire && m.fireCd === 0) {
    m.fireCd = stats.fireCooldown;
    did |= Did.Fire;
  }
  if (input.buttons & Btn.Use && m.useCd === 0 && canUse) {
    m.useCd = stats.useCooldown;
    did |= Did.Use;
  }
  return did;
}

export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** What moves a shot, on the server and in the client that predicts it. */
export interface Flight {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Ticks it has left. */
  life: number;
}

export function launchFlight(
  { angle, speed, life }: Pick<ShotBirth, 'angle' | 'speed' | 'life'>,
  x: number,
  y: number,
): Flight {
  return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life };
}

/** The path only depends on how the shot was born: nothing steers it later. */
export function stepFlight(f: Flight, ticks = 1): void {
  f.x += f.vx * DT * ticks;
  f.y += f.vy * DT * ticks;
  f.life -= ticks;
}
