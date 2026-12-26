// ¿Es reproducible desde semilla + registro de inputs? ¿Cuánto cuesta?
import { gzipSync } from 'node:zlib'; import { S, load } from './ce.mjs';
const { World, GameHost, Phase, TICK_RATE } = S; const { botInput } = await load('packages/shared/test/bot.ts');
// Estado completo en JSON (los campos private de TS son campos normales): Map -> array.
const dump = (w) => JSON.stringify({ ...w, players: [...w.players], events: 0 });
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
function record(n, seed, churn) {
  const log = []; const host = new GameHost(2, () => seed); const w = host.world; const op = (...a) => log.push([w.tick, ...a]);
  // Se graba en la frontera del World: es lo único que lo modifica desde fuera.
  for (const k of ['addPlayer', 'removePlayer', 'start', 'applyInput']) { const f = w[k].bind(w); w[k] = (...a) => { op(k, ...structuredClone(a)); return f(...a); }; }
  for (let i = 0; i < n; i++) host.join(); host.start(); const hashes = []; let seq = 0;
  while (w.phase === Phase.Playing && w.tick < TICK_RATE * 900) { seq++;
    if (churn && w.tick === 3000) host.leave(1); if (churn && w.tick === 4000) { host.join(); }
    for (const p of w.players.values()) if ((seq * 7 + p.id) % 11) host.input(p.id, botInput(w, p, seq, 22)); host.step(); if (w.tick % 300 === 0) hashes.push(hash(dump(w))); }
  return { seed, log, hashes, ticks: w.tick };
}
function replay({ seed, log, ticks }) { const w = new World(seed), hashes = []; let i = 0;
  for (let t = 0; t < ticks; t++) { while (i < log.length && log[i][0] === t) { const [, k, ...a] = log[i++]; w[k](...a); } w.step(); if (w.tick % 2 === 0) w.events.length = 0; if (w.tick % 300 === 0) hashes.push(hash(dump(w))); } return hashes; }
let ok = 0, total = 0; let ex; for (let n = 1; n <= 4; n++) for (let s = 1; s <= 5; s++) { const r = record(n, s * 101, n > 1 && s % 2 === 0); const h = replay(r); total++; if (JSON.stringify(h) === JSON.stringify(r.hashes)) ok++; ex = r; }
console.log(`repeticiones idénticas (hash del estado cada 10 s): ${ok}/${total}, con abandonos y entradas tardías en 8 de ellas`);
const inputs = ex.log.filter((l) => l[1] === 'applyInput'); const bin = Buffer.concat(inputs.map(([t, , id, i]) => { const b = Buffer.alloc(9); b.writeInt8(i.mx, 0); b.writeInt8(i.my, 1); b.writeInt16BE(i.ax, 2); b.writeInt16BE(i.ay, 4); b[6] = i.buttons; b[7] = i.crop | id << 4; b[8] = t & 255; return b; }));
const t0 = performance.now(); replay(ex); const ms = performance.now() - t0;
console.log({ partida: `4 jugadores, ${Math.round(ex.ticks / 30)} s`, inputs: inputs.length, binarioKB: Math.round(bin.length / 1024), gzipKB: Math.round(gzipSync(bin).length / 1024), reproducirMs: Math.round(ms), vecesTiempoReal: Math.round(ex.ticks * 1000 / 30 / ms) });
const w = new World(1); const cl = Object.setPrototypeOf(structuredClone(w), World.prototype); cl.addPlayer(0); cl.step(); console.log('clonar el World a mitad de partida con structuredClone + prototipo: funciona, tick', cl.tick);
