/** Relevo de riego: crece más rápido si riega alguien distinto de quien plantó. node relay.ts [semillas] */
import { f1, many, mean, pad, team, win } from './bots.ts';
import { PROPOSAL, apply } from './rules.ts';
const N = Number(process.argv[2] ?? 60), rows: any[] = [['Jug.', 'fracción de crecimiento', 'sin relevo: win %', 'vida', 'con relevo: win %', 'vida', 'sin coordinarse: win %'], Array(7).fill('---')];
for (const n of [2, 3, 4]) for (const relay of [1, 0.7]) { apply({ ...PROPOSAL, relay }); const T = { harvest: 'adapt' as const, plots: 12 };
  const a = many(team(n, T), N), b = many(team(n, { ...T, relay: true }), N), c = many(team(n, { ...T, solo: true }), N); rows.push([n, relay, f1(win(a)), f1(mean(a, (x) => x.hp)), f1(win(b)), f1(mean(b, (x) => x.hp)), f1(win(c))]); }
console.log(pad(rows));
