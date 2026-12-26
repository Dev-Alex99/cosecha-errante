/** Economía por cultivo: teoría (config) + daño real por unidad disparada (simulación). */
import { S, f1, many, mean, pad, team } from './bots.ts';
const { CROPS, CORN_SHOT, CHILI_CONE, BOMB, BEAST, PEBBLE, PLAYER, nightBudget, World } = S;
const W = 2.5; // s de media entre que una parcela queda lista y alguien la atiende (plantar+regar+cosechar)
const maxHit = [CORN_SHOT.pellets * CORN_SHOT.damage, CHILI_CONE.damage + CHILI_CONE.burnPerSec * CHILI_CONE.burnTicks / 30, BOMB.damage];
const rows: any[] = [['Cultivo', 'cosecha en', 'ciclo s', 'uds', 'comida/s·parcela', 'comida/acción', 'daño teórico/ud', 'daño real/ud', 'daño real/s·parcela', 'daño real/punto de comida', 'parcelas para alimentar'], Array(11).fill('---')];
for (let c = 0; c < 3; c++) {
  const real = [1, 4].map((n) => { const r = many(team(n, { mix: [c] }), 60); return mean(r, (x) => x.dmgCrop) / Math.max(1, mean(r, (x) => x.used[c])); });
  const d = (real[0] + real[1]) / 2 + (c === 1 ? 12 : 0); // quemadura: ~12 de los 18 posibles
  const g = CROPS[c];
  for (const [st, t, m] of [['madura', g.grow, 1], ['inquieta', g.grow + g.ripe, S.RESTLESS_MULT], ['despierta', g.grow + g.ripe + g.restless, S.AWAKENED_MULT]] as any) {
    const cyc = t / 30 + W, u = g.yield * m;
    rows.push([g.name, st, f1(cyc), u, (u * g.food / cyc).toFixed(2), f1(u * g.food / (m === S.AWAKENED_MULT ? 2 : 3)), f1(maxHit[c]), f1(d), f1(u * d / cyc), f1(d / g.food), (BEAST.foodPerSec / (u * g.food / cyc)).toFixed(2)]);
  }
}
console.log(pad(rows));
console.log('\nHonda: ', PEBBLE.damage * 30 / PLAYER.fireCooldown, 'dps gratis, alcance', PEBBLE.speed * PEBBLE.life / 30, 'px. Demanda de comida:', BEAST.foodPerSec, '/s fija para 1-4 jugadores.');
const hpAvg = (d: number) => d >= 2 ? (30 * .5 + 20 * .25 + 20 * .25) : 25, cost = (d: number) => d >= 2 ? .5 + .25 * 1.5 + .25 * 2 : 1.25;
const r2: any[] = [['Jugadores', 'noche', 'presupuesto', 'HP total', 'HP/s (45 s)', 'dps honda equipo', 'honda cubre'], Array(7).fill('---')];
for (const n of [1, 2, 3, 4]) for (const d of [1, 2, 3, 4]) { const b = nightBudget(d, n), hp = b / cost(d) * hpAvg(d) * (1 + .15 * (n - 1)), dps = n * PEBBLE.damage * 30 / PLAYER.fireCooldown; r2.push([n, d, f1(b), f1(hp), f1(hp / 45), f1(dps), (dps / (hp / 45)).toFixed(2) + 'x']); }
console.log('\n' + pad(r2));
