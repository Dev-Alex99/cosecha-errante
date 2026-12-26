// Bytes, CPU y ancho de banda a escala 1.0. Un solo hilo.
import { deflateRawSync } from 'node:zlib';
import { S, input, load } from './ce.mjs';
const { World, GameHost, Btn, encodeSnapshot, withAck, decodeSnapshot } = S;
const { playRun } = await load('packages/shared/test/bot.ts');
const pct = (a, q) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];

// Escenas mantenidas a un recuento fijo, con todo moviéndose de verdad.
function scene(n, seed = 1) {
  const h = new GameHost(2, () => seed); for (let i = 0; i < 4; i++) h.join(); h.start(); const w = h.world; let q = 0;
  const top = () => { w.beastHp = 240; w.food = 60; w.distance = 0; w.clock = 1; w.night = true; w.stock = [99, 99, 99];
    for (const p of w.players.values()) { p.hp = 100; }
    while (w.enemies.length < n.enemies) w.spawnEnemy(w.enemies.length % 6, Math.sin(w.enemies.length + q) * 280, Math.cos(w.enemies.length * 3 + q) * 150, true);
    while (w.projectiles.length < n.shots) w.shoot(3, 255, Math.random() * 100, Math.random() * 100, Math.random() * 6.28, 125, 60, 1);
    while (w.pickups.length < n.pickups) w.dropPickup(w.pickups.length % 3, Math.sin(q + w.pickups.length) * 250, Math.cos(q * 2 + w.pickups.length) * 140);
    for (let i = 0; i < 24; i++) if (!w.plots[i].stage) w.plots[i] = { stage: 2, crop: i % 3, t: i * 9 }; };
  return { h, w, step() { q++; top(); for (let i = 0; i < 4; i++) h.input(i, input({ seq: q, mx: Math.round(Math.cos(q / 20 + i) * 127), my: Math.round(Math.sin(q / 17 + i) * 127), buttons: Btn.Fire | (q % 15 === i ? Btn.Use : 0), ax: 200 - i * 90, ay: 50 })); return h.step(); } };
}
const scenes = { 'prototipo, noche normal': { enemies: 20, shots: 15, pickups: 6 }, '1.0 pico habitual': { enemies: 49, shots: 60, pickups: 30 }, '1.0 jefe + plantas despiertas': { enemies: 73, shots: 120, pickups: 50 }, 'exceso': { enemies: 120, shots: 200, pickups: 80 } };
console.log('Partidas reales de bots, bytes máx por nº de jugadores:', [1, 2, 3, 4].map((p) => playRun(p, 9).maxBytes));
for (const [name, n] of Object.entries(scenes)) {
  const s = scene(n), size = [], flate = [], delta = [], noshots = []; let prev = null;
  for (let i = 0; i < 900; i++) { const o = s.step(); if (!o) continue; const b = o.get(0); size.push(b.length); const sn = decodeSnapshot(b);
    if (size.length % 10 === 1) flate.push(deflateRawSync(b, { level: 1 }).length);
    // Alternativa: disparos como evento de nacimiento (12 B una vez) y sin su posición en cada snapshot.
    const born = prev ? [...sn.shots.keys()].filter((k) => !prev.shots.has(k)).length : sn.shots.size; noshots.push(b.length - sn.shots.size * 9 + born * 12); prev = sn; }
  const avg = size.reduce((a, b) => a + b) / size.length, wire = (x) => ((x + 4 + 40 + 14) * 15 * 8 / 1000);
  console.log(name, n, { bytes: { media: Math.round(avg), p95: pct(size, 0.95), max: Math.max(...size) }, deflate: Math.round(flate.reduce((a, b) => a + b) / flate.length), disparosComoEvento: Math.round(noshots.reduce((a, b) => a + b) / noshots.length), kbpsPorCliente: Math.round(wire(avg)), Mbps50salas: +(wire(avg) * 200 / 1000).toFixed(1), GBporHora50salas: +(wire(avg) * 200 * 3600 / 8 / 1e6).toFixed(1) });
}
for (const [name, n] of Object.entries(scenes)) {
  const rooms = Array.from({ length: 50 }, (_, i) => scene(n, i + 1)); const times = [];
  for (let i = 0; i < 600; i++) { const t0 = performance.now(); for (const r of rooms) r.step(); times.push(performance.now() - t0); }
  const m = times.slice(100); console.log(`50 salas, ${name}: ms por tick (presupuesto 33,3)`, { p50: +pct(m, 0.5).toFixed(2), p99: +pct(m, 0.99).toFixed(2), max: +Math.max(...m).toFixed(2) });
}
