/** Decisión (a) como un continuo: ¿cuánta comida conviene reservar antes de disparar? node reserve.ts <original|propuesta> [semillas] [override JSON] [jugadores JSON] */
import { f1, many, mean, pad, team, win } from './bots.ts';
import { ORIGINAL, PROPOSAL, apply } from './rules.ts';
const N = Number(process.argv[3] ?? 60), R = apply({ ...(process.argv[2] === 'original' ? ORIGINAL : PROPOSAL), ...JSON.parse(process.argv[4] ?? '{}') });
const res = [0, 10, 20, 35, 50, 70, 1e6], rows: any[] = [['Jug.', ...res.map((x) => (x > 1e5 ? 'todo (nunca dispara)' : 'reserva ' + x))], Array(res.length + 1).fill('---')];
for (const n of JSON.parse(process.argv[5] ?? "[1,2,3,4]")) rows.push([n, ...res.map((reserve) => { const x = many(team(n, { harvest: 'adapt', plots: Math.min(R.plots, 6 * n), reserve }), N); return f1(win(x)) + ' (' + f1(mean(x, (q) => q.hp)) + ')'; })]);
console.log(`\n${process.argv[2]}: victoria % (vida media)\n` + pad(rows));
