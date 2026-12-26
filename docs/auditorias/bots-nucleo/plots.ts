/** Barrido de nº de parcelas: ¿cuánta granja hace falta? node plots.ts <jugadores> [semillas] */
import { f1, many, mean, pad, team, win } from './bots.ts';
const n = Number(process.argv[2] ?? 1), N = Number(process.argv[3] ?? 100);
const rows: any[] = [['Parcelas', 'sin munición: win %', 'vida', 'maíz: win %', 'vida', 'mezcla+munición: win %', 'vida', 'sobra', 'ocio %'], Array(9).fill('---')];
for (const plots of [1, 2, 3, 4, 6, 9, 12, 18, 24]) {
  const a = many(team(n, { plots, ammo: 'never' }), N), b = many(team(n, { plots, mix: [0] }), N), c = many(team(n, { plots }), N);
  rows.push([plots, f1(win(a)), f1(mean(a, (r) => r.hp)), f1(win(b)), f1(mean(b, (r) => r.hp)), f1(win(c)), f1(mean(c, (r) => r.hp)), f1(mean(c, (r) => r.stockEnd)), f1(100 * mean(c, (r) => r.idle))]);
}
console.log(`\n${n} jugador(es)\n` + pad(rows));
