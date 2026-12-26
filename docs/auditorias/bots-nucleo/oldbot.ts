/** Disecciona al bot original (packages/shared/test/bot.ts): de dónde viene el daño, por qué pierde y por qué no cae. */
import { pathToFileURL } from 'node:url';
import { SRC, S, f1, pad } from './bots.ts';
const { botInput } = await import(pathToFileURL(SRC + '/../test/bot.ts').href);
const { World, Phase, EnemyKind, PLAYER, Ev } = S, N = Number(process.argv[2] ?? 200);
const rows: any[] = [['Jug.', 'victoria %', 'corazón', 'hambre', 'autolevantarse', 'daño a jugador/partida', 'golpes/jug·min', 'plantas despiertas %', 'caídas', 's en caer la bestia de 75 % a 0', 'tiempo con comida <1 (s)', 'almacén final (uds)'], Array(12).fill('---')];
for (const n of [1, 2, 3, 4]) { const a = { win: 0, heart: 0, starve: 0, self: 0, pd: 0, hits: 0, plant: 0, downs: 0, col: [] as number[], hungry: 0, stock: 0, t: 0 };
  for (let k = 0; k < N; k++) { const w: any = new World(k * 7919 + 1); for (let i = 0; i < n; i++) w.addPlayer(i); w.start(); let seq = 0, t75 = 0;
    const hb = w.hurtBeast; w.hurtBeast = function (d: number) { if (d < 1) a.starve += d; else if (d === PLAYER.selfReviveBeastCost) a.self += d; else a.heart += d; return hb.call(this, d); };
    const hp = w.hurtPlayer; w.hurtPlayer = function (q: any, d: number) { if (!q.downed && q.invuln === 0) { a.pd += d; a.hits++; if (d !== 9 && w.enemies.some((e: any) => e.kind >= EnemyKind.Corn)) a.plant += d; } return hp.call(this, q, d); };
    while (w.phase === Phase.Playing && w.tick < 27000) { seq++; for (const p of w.players.values()) w.applyInput(p.id, botInput(w, p, seq, 22)); w.step(); if (w.food < 1) a.hungry++; if (!t75 && w.beastHp < 180) t75 = w.tick; for (const e of w.events) if (e.type === Ev.Down) a.downs++; w.events.length = 0; }
    if (w.phase === Phase.Won) a.win++; else a.col.push((w.tick - t75) / 30); a.stock += w.stock[0] + w.stock[1] + w.stock[2]; a.t += w.tick / 1800; }
  rows.push([n, f1(100 * a.win / N), f1(a.heart / N), f1(a.starve / N), f1(a.self / N), f1(a.pd / N), f1(a.hits / a.t / n), f1(100 * a.plant / (a.pd || 1)), f1(a.downs / N), a.col.length ? f1(a.col.sort((x, y) => x - y)[a.col.length >> 1]) + ` (n=${a.col.length})` : '-', f1(a.hungry / 30 / N), f1(a.stock / N)]); }
console.log(pad(rows));
