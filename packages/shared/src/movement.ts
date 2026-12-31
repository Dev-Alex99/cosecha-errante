import { ARENA_RX, ARENA_RY, DT, FOUNTAIN, HEART_RADIUS, HILL, PLAYER, WAY } from './config.ts';
import { BUILDINGS } from './content/buildings/index.ts';
import type { ShotBirth } from './content/defs.ts';
import type { PlayerStats } from './stats.ts';
import { hypot } from './hypot.ts';

export const Btn = { Fire: 1, Use: 2, Dash: 4, Interact: 8 } as const;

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
}

export const Did = { Fire: 1, Use: 2, Dash: 4 } as const;

export function createMover(x = 0, y = 40): Mover {
  return { x, y, dashT: 0, dashCd: 0, dashX: 0, dashY: 0, fireCd: 0, useCd: 0 };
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

const WALLS = [FOUNTAIN, ...Object.values(BUILDINGS).flatMap(({ walls }) => walls ?? [])];
/** From the start of the way to the village to its end. */
const [WAY_X, WAY_Y] = [WAY.to.x - WAY.from.x, WAY.to.y - WAY.from.y];

/**
 * The same with the beast lying beside the village: the shell, the way over its head and the hill, all in one, but for the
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
  if ((x / (ARENA_RX - margin)) ** 2 + (y / (ARENA_RY - margin)) ** 2 <= 1) return;
  const onHill = Math.sqrt(((x - HILL.x) / (HILL.rx - margin)) ** 2 + ((y - HILL.y) / (HILL.ry - margin)) ** 2);
  if (onHill <= 1) return;
  const part = ((x - WAY.from.x) * WAY_X + (y - WAY.from.y) * WAY_Y) / (WAY_X ** 2 + WAY_Y ** 2),
    along = Math.max(0, Math.min(1, part));
  const [mx, my] = [WAY.from.x + WAY_X * along, WAY.from.y + WAY_Y * along];
  const off = hypot(x - mx, y - my),
    side = WAY.side - margin;
  if (off <= side) return;
  // The closest of the three edges.
  p.x = mx + ((x - mx) * side) / off;
  p.y = my + ((y - my) * side) / off;
  let least = off - side;
  const shell = { x, y };
  clampToArena(shell, margin);
  const hill = { x: HILL.x + (x - HILL.x) / onHill, y: HILL.y + (y - HILL.y) / onHill };
  for (const edge of [shell, hill]) {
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
    m.x += dx * stats.speed * DT;
    m.y += dy * stats.speed * DT;
  }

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
