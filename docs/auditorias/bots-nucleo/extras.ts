/** Comprobaciones sueltas: coordinación (original vs propuesta) y compañero ausente. node extras.ts [semillas] */
import { f1, many, pad, team, win } from './bots.ts';
import { ORIGINAL, PROPOSAL, apply } from './rules.ts';
const N = Number(process.argv[2] ?? 60);
let rows: any[] = [['reglas', 'jug.', 'coordinados', 'sin repartir parcelas, turnos de comida', 'sin coordinar nada'], Array(5).fill('---')];
for (const [k, R] of [['original', ORIGINAL], ['propuesta', PROPOSAL]] as any) for (const n of [2, 3, 4]) { const r = apply(R), T = { harvest: 'adapt' as const, plots: Math.min(r.plots, 6 * n) };
  rows.push([k, n, ...[{}, { solo: true, turnos: true }, { solo: true }].map((x) => f1(win(many(team(n, { ...T, ...x }), N))))]); }
console.log(pad(rows));
// Un ausente: ¿basta con escalar por jugadores activos?
rows = [['jug. en sala', '1 ausente, escala por sala', '1 ausente, escala por activos'], Array(3).fill('---')];
for (const n of [2, 3, 4]) { const P = PROPOSAL as any, t = [...team(n - 1, { harvest: 'adapt', plots: Math.min(12, 6 * n) }), ...team(1, { still: true })];
  apply(P); const a = win(many(t, N)); const sh = (x: number[]) => x.map((_, i) => x[Math.max(0, i - 1)]);
  apply({ ...P, hungerN: sh(P.hungerN), nightN: sh(P.nightN) }); rows.push([n, f1(a), f1(win(many(t, N)))]); }
console.log('\n' + pad(rows));
