// El Game real del cliente contra el GameHost real, con red y tiempo virtuales. TCP: entrega en orden; perder un segmento
// retrasa todo lo que viene detrás (bloqueo de cabeza de línea). Coste de pérdida modelado: RTT + 100 ms (3 ACK duplicados a 30 paq/s).
import { S, load } from './ce.mjs';
globalThis.document = { hidden: false };
const { Game } = await load('packages/client/src/game.ts');
const { GameHost, decodeInput, encodeInput, decodeSnapshot, TICK_RATE } = S;
function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
class Pipe { q = []; lastAt = 0; constructor(o, r) { this.o = o; this.r = r; }
  push(now, d) { let at = now + this.o.rtt / 2 + this.r() * this.o.jit; if (this.r() < this.o.loss) at += this.o.rtt + 100;
    for (const [a, b] of this.o.stalls ?? []) if (now >= a && now < b) at = Math.max(at, b + this.o.rtt / 2);
    at = Math.max(at, this.lastAt); this.lastAt = at; this.q.push([at, d]); }
  pull(now) { const out = []; while (this.q.length && this.q[0][0] <= now) out.push(this.q.shift()[1]); return out; } }
export function sim(o, seconds = 60) {
  const r = rng(o.seed ?? 5), host = new GameHost(2, () => 3), id = host.join(); host.start();
  const up = new Pipe(o, r), down = new Pipe(o, r), born = new Map();
  let now = 0, dropped = 0; const lat = [], qlen = [], starve = { f: 0, n: 0 }, delay = [], corr = []; let empty = 0, ticks = 0, snaps = 0;
  const link = { sendInput: (i) => { born.set(i.seq, now); up.push(now, encodeInput(i)); }, send() {}, update() {}, close() {}, onSnapshot() {} };
  const controls = { crop: 0, mouseX: 0, mouseY: 0, sample: () => { const a = Math.floor(now / 350) * 2.4; return { mx: Math.round(Math.cos(a) * 127), my: Math.round(Math.sin(a) * 127), buttons: now % 1500 < 40 ? 4 : 0 }; } };
  const view = { screenToWorld: () => ({ x: 50, y: 0 }), render() {}, effect() {}, hurtShake() {} }, hud = { update() {}, banner() {} };
  const g = new Game(link, view, hud, controls); g.welcome(id, 2);
  const rec = g.reconcile.bind(g); g.reconcile = (me, s, first) => { const x = g.mover.x, y = g.mover.y; rec(me, s, first); const d = Math.hypot(g.mover.x - x, g.mover.y - y); if (!first) { corr.push(d); if (d > 48) snaps++; } };
  const seat = host.seats.get(id), input0 = host.input.bind(host);
  let nextTick = 0, nextFrame = 0; const FR = 1000 / 60, DT = 1000 / TICK_RATE; let serverTick = 0;
  while (now < seconds * 1000) {
    now = Math.min(nextTick, nextFrame);
    if (now === nextTick) {
      for (const b of up.pull(now)) { const n = seat.queue.length; const i = decodeInput(b); input0(id, i); if (seat.queue.length === n && i.seq > seat.ack) dropped++; }
      const w = host.world; w.beastHp = 240; w.food = 60; w.distance = 0; w.clock = 1; // día infinito: aislamos la red
      const before = seat.ack; qlen.push([now, seat.queue.length]); if (!seat.queue.length && now > 2000) empty++; ticks++;
      const out = host.step(); serverTick = w.tick;
      for (let s = before + 1; s <= seat.ack; s++) if (born.has(s)) { if (now > 2000) lat.push([now, now - born.get(s)]); born.delete(s); }
      if (out) down.push(now, out.get(id)); nextTick += DT;
    }
    if (now === nextFrame) {
      for (const b of down.pull(now)) g.receive(b);
      g.frame((FR / 1000) * (o.drift ?? 1));
      if (g.latest && now > 2000) { starve.n++; if (g.renderTick >= g.latest.tick) starve.f++; delay.push((serverTick - g.renderTick) * DT); }
      nextFrame += FR;
    }
  }
  const p = (a, q) => { const b = [...a].sort((x, y) => x - y); return +(b[Math.floor((b.length - 1) * q)] ?? 0).toFixed(1); };
  return { lat, qlen, resumen: { inputAplicado_ms: [p(lat.map((l) => l[1]), 0.5), p(lat.map((l) => l[1]), 0.95)], colaMedia: +(qlen.reduce((a, b) => a + b[1], 0) / qlen.length).toFixed(1), ticksSinInput: ((empty / ticks) * 100).toFixed(1) + '%', inputsDescartados: dropped, interpolacionCongelada: ((starve.f / starve.n) * 100).toFixed(1) + '%', retrasoVisual_ms: [p(delay, 0.5), p(delay, 0.95)], correccion_px: { p95: p(corr, 0.95), p99: p(corr, 0.99), max: p(corr, 1) }, saltos48px: snaps } };
}
const cases = {
  'LAN 10 ms': { rtt: 10, jit: 2, loss: 0 }, '80 ms ±10': { rtt: 80, jit: 10, loss: 0 }, '150 ms ±30': { rtt: 150, jit: 30, loss: 0 },
  '150 ms ±30, 1% pérdida': { rtt: 150, jit: 30, loss: 0.01 }, '200 ms ±60, 2% pérdida': { rtt: 200, jit: 60, loss: 0.02 },
  '80 ms, wifi con cortes de 400 ms cada 5 s': { rtt: 80, jit: 10, loss: 0, stalls: Array.from({ length: 12 }, (_, i) => [i * 5000 + 3000, i * 5000 + 3400]) },
};
if (process.argv[1].endsWith('05-netsim.mjs')) {
  for (const [k, o] of Object.entries(cases)) console.log(k, JSON.stringify(sim(o).resumen));
  console.log('\nCola permanente: 80 ms constantes, UN solo corte de 300 ms en t=20 s');
  const { lat, qlen } = sim({ rtt: 80, jit: 0, loss: 0, stalls: [[20_000, 20_300]] }, 120);
  const m = (a, from, to) => +(a.filter((x) => x[0] >= from && x[0] < to).reduce((s, x, _, l) => s + x[1] / l.length, 0)).toFixed(1);
  for (const [a, b] of [[5, 20], [25, 40], [60, 80], [100, 120]]) console.log(`${a}-${b} s: input tarda ${m(lat, a * 1000, b * 1000)} ms en aplicarse; cola ${m(qlen, a * 1000, b * 1000)} ticks`);
  console.log('\nReloj del cliente +0,2 % rápido, 80 ms:'); { const { lat } = sim({ rtt: 80, jit: 0, loss: 0, drift: 1.002 }, 180); for (const [a, b] of [[5, 20], [60, 80], [160, 180]]) console.log(`${a}-${b} s: ${m(lat, a * 1000, b * 1000)} ms`); }
}
