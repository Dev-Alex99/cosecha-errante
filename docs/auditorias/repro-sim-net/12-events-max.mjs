// ¿Se acerca alguna partida de bots al tope de 200 eventos por snapshot?
import { S, load } from './ce.mjs'; const { botInput } = await load('packages/shared/test/bot.ts');
let max = 0; for (let n = 1; n <= 4; n++) for (let s = 1; s <= 10; s++) { const h = new S.GameHost(2, () => s * 7919); for (let i = 0; i < n; i++) h.join(); h.start(); const w = h.world; let q = 0;
  while (w.phase === 1 && w.tick < 27000) { q++; for (const p of w.players.values()) h.input(p.id, botInput(w, p, q, 22)); const o = h.step(); if (o) max = Math.max(max, S.decodeSnapshot(o.get(0)).events.length); } }
console.log('máximo de eventos en un snapshot, 40 partidas:', max);
