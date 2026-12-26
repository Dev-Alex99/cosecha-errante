/** Informe de equilibrio: `node packages/shared/test/balance.ts [partidas]` */
import { playRun } from './bot.ts';

const runs = Number(process.argv[2] ?? 30);
for (let players = 1; players <= 4; players++) {
  const t0 = performance.now();
  const all = Array.from({ length: runs }, (_, i) => playRun(players, i * 7919 + 1));
  const avg = (f: (r: (typeof all)[number]) => number): number =>
    Math.round((all.reduce((a, r) => a + f(r), 0) / runs) * 10) / 10;
  const ticks = all.reduce((a, r) => a + r.seconds * 30, 0);
  console.log({
    players,
    victorias: `${Math.round(avg((r) => (r.won ? 100 : 0)))}%`,
    segundos: avg((r) => r.seconds),
    vidaBestia: avg((r) => r.beastHp),
    bajas: avg((r) => r.kills),
    despertadas: avg((r) => r.awakened),
    caidas: avg((r) => r.downs),
    bytesMax: Math.max(...all.map((r) => r.maxBytes)),
    usPorTick: Math.round(((performance.now() - t0) * 1000) / ticks),
  });
}
