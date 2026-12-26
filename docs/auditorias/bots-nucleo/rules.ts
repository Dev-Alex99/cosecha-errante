/** Conjuntos de reglas. Necesita una copia de shared con propuesta.diff aplicado (CE_SRC). apply() muta la config en memoria. */
import { S, refreshOrder } from './bots.ts';
const { BEAST, BOMB, CHILI_CONE, CROPS, ENEMIES, NIGHT, PEBBLE, PLOTS, RULES } = S, sec = (s: number) => s * 30;
export interface Rules { pebble: number; hunger: number; hungerN: number[]; nightN: number[] | null; barn: number; plots: number; night: number; perDay: number; extra: number; contagion: boolean; leash: number; heartInvuln: number; relay: number; grow: number[]; ripe: number[]; yields: number[]; food: number[]; bombR: number; chili: number[] }
export const ORIGINAL: Rules = { pebble: 10, hunger: 0.7, hungerN: [1, 1, 1, 1], nightN: null, barn: Infinity, plots: 24, night: 8, perDay: 11, extra: 1.3, contagion: false, leash: Infinity, heartInvuln: 0, relay: 1, grow: [13, 17, 24], ripe: [14, 12, 11], yields: [3, 2, 1], food: [5, 7, 17], bombR: 48, chili: [26, 96] };
const ALL = PLOTS.map((p: any) => ({ ...p }));
export function apply(o: Partial<Rules>): Rules {
  const r = { ...ORIGINAL, ...o };
  PEBBLE.damage = r.pebble; BEAST.foodPerSec = r.hunger; NIGHT.base = r.night; NIGHT.perDay = r.perDay; NIGHT.perExtraPlayer = r.extra;
  Object.assign(RULES, { barn: r.barn, hungerByPlayers: r.hungerN, nightByPlayers: r.nightN, contagion: r.contagion, awakenedLeash: r.leash, heartInvuln: r.heartInvuln, relayGrow: r.relay });
  CROPS.forEach((c: any, i: number) => { c.grow = sec(r.grow[i]); c.ripe = sec(r.ripe[i]); c.yield = r.yields[i]; c.food = r.food[i]; });
  BOMB.radius = r.bombR; [CHILI_CONE.damage, CHILI_CONE.range] = r.chili;
  // 24 → cuatro bancales de 6; 12 → la fila interior de cada bancal
  const keep = r.plots === 24 ? ALL : ALL.filter((_: any, i: number) => (i < 12 ? Math.floor(i / 3) % 2 === 1 : Math.floor(i / 3) % 2 === 0)).slice(0, r.plots);
  PLOTS.splice(0, PLOTS.length, ...keep); refreshOrder();
  return r;
}
/** Punto de partida propuesto (no definitivo: hay que afinarlo con personas). */
export const PROPOSAL: Partial<Rules> = {
  pebble: 5, barn: 10, plots: 12, leash: 120, chili: [20, 80],
  hunger: 1, hungerN: [2, 2.7, 3.2, 3.6],   // comida/s según jugadores (original: 0,7 fijo)
  nightN: [1, 3.4, 4, 5],                   // × presupuesto nocturno (original: 1 / 2,3 / 3,6 / 4,9)
};
