/** Quita de la propuesta una regla cada vez y mira qué decisión se rompe. node ablation.ts <jugadores> [semillas] */
import { f1, many, mean, pad, team, win, type Policy } from './bots.ts';
import { ORIGINAL as O, PROPOSAL, apply, type Rules } from './rules.ts';
const n = Number(process.argv[2] ?? 1), N = Number(process.argv[3] ?? 60);
const cases: [string, Partial<Rules>][] = [['propuesta completa', {}], ['honda 10', { pebble: O.pebble }], ['granero sin límite', { barn: O.barn }], ['hambre original', { hunger: O.hunger, hungerN: O.hungerN }], ['24 parcelas', { plots: 24 }], ['despiertas siguen al jugador', { leash: O.leash }], ['+ contagio entre vecinas', { contagion: true }], ['+ corazón invulnerable 8 ticks', { heartInvuln: 8 }], ['noches originales', { nightN: null }], ['chile original', { chili: O.chili }]];
const pols: [string, Partial<Policy>][] = [['adaptativa', {}], ['madura', { harvest: 'ripe' }], ['inquieta', { harvest: 'restless' }], ['despertar', { harvest: 'awaken' }], ['sin munición', { ammo: 'never' }], ['munición sin medida', { ammo: 'spam' }], ['solo chile', { mix: [1] }], ['solo calabaza', { mix: [2] }], ['2 parcelas', { plots: 2 }]];
const rows: any[] = [['reglas', ...pols.map((p) => p[0]), 'sobra (comida)'], Array(pols.length + 2).fill('---')];
for (const [name, x] of cases) { const R = apply({ ...PROPOSAL, ...x }); const rs = pols.map(([, p]) => many(team(n, { harvest: 'adapt', plots: Math.min(R.plots, 6 * n), ...p }), N)); rows.push([name, ...rs.map((r) => f1(win(r))), f1(mean(rs[0], (r) => r.stockEnd))]); }
console.log(`\n${n} jugador(es), victoria %\n` + pad(rows));
