/** Busca, para cada nº de jugadores, el multiplicador (nightN o hungerN) que deja a la habilidad media en ~70 %.
 *  node tune.ts '<reglas JSON>' <nightN|hungerN> [jugadores JSON] [objetivo] [semillas] */
import { f1, many, mean, team, win } from './bots.ts';
import { apply } from './rules.ts';
const r = JSON.parse(process.argv[2]), lever = process.argv[3], ns = JSON.parse(process.argv[4] ?? '[1,2,3,4]'), goal = Number(process.argv[5] ?? 70), N = Number(process.argv[6] ?? 40);
for (const n of ns) { let lo = 0.3, hi = lever === 'nightN' ? n * 2.5 : 1 + n * 1.2;
  for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; apply({ ...r, [lever]: [m, m, m, m] }); if (win(many(team(n, { harvest: 'adapt', plots: 6 * n }), N)) >= goal) lo = m; else hi = m; }
  const m = (lo + hi) / 2; apply({ ...r, [lever]: [m, m, m, m] }); const x = many(team(n, { harvest: 'adapt', plots: 6 * n }), N);
  console.log(n, lever, m.toFixed(2), 'win', f1(win(x)), 'hambre', f1(mean(x, (q) => q.starve)), 'corazón', f1(mean(x, (q) => q.heart)), 's', f1(mean(x, (q) => q.s)), 'ocio', f1(100 * mean(x, (q) => q.idle)), 'dado', f1(mean(x, (q) => q.fed.reduce((a, b) => a + b))), 'disp', f1(mean(x, (q) => q.used.reduce((a, b) => a + b)))); }
