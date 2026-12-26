/** Curvas por minuto o por fase. node pacing.ts [min|fase] [semillas] [propuesta] */
import { f1, pad, run, team, type Policy, type Result } from './bots.ts';
const byPhase = process.argv[2] === 'fase', N = Number(process.argv[3] ?? 100);
if (process.argv[4] === 'propuesta') { const { PROPOSAL, apply } = await import('./rules.ts'); apply(PROPOSAL); }
const sets: [string, Partial<Policy>][] = process.argv[4] === 'propuesta' ? [['propuesta', { harvest: 'adapt' }]] : [['equilibrada, 24 parcelas', {}], ['granja justa: 2 parcelas/jugador', { plots: 0 }]];
for (const [name, pol] of sets) for (const n of [1, 2, 3, 4]) {
  const p = { ...pol }; if (p.plots === 0) p.plots = 2 * n; else if (process.argv[4]) p.plots = Math.min(12, 6 * n);
  const rs: Result[] = Array.from({ length: N }, (_, i) => run({ policies: team(n, p), seed: i * 7919 + 1, byPhase }));
  const rows: any[] = [[byPhase ? 'fase' : 'min', 'enemigos', 'HP vivo', 'HP aparecido/s', 'comida', 'almacén (comida)', 'vida bestia', 'rápido %', 'combate %', 'granja %', 'alimentar %', 'ocio %'], Array(12).fill('---')];
  const len = Math.max(...rs.map((r) => r.minutes.length));
  for (let k = 0; k < len; k++) {
    const ms = rs.map((r) => r.minutes[k]).filter(Boolean); if (ms.length < N / 4) continue;
    const T = ms.reduce((a, m) => a + m.ticks, 0), s = (f: any) => ms.reduce((a, m) => a + f(m), 0) / T;
    rows.push([byPhase ? (k % 2 ? 'noche ' : 'día ') + (Math.floor(k / 2) + 1) : k + 1, f1(s((m: any) => m.enemies)), f1(s((m: any) => m.threatHp)), f1(s((m: any) => m.spawnedHp) * 30), f1(s((m: any) => m.food)), f1(s((m: any) => m.stockFood)), f1(s((m: any) => m.beastHp)), f1(100 * s((m: any) => m.fast)),
      ...['combate', 'granja', 'alimentar', 'nada'].map((d) => f1((100 / n) * s((m: any) => m.busy[d])))]);
  }
  console.log(`\n#### ${n} jugador(es) — ${name}\n` + pad(rows));
}
