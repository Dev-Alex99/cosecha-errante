// Carga real: 50 salas x 4 clientes WebSocket contra un proceso servidor propio (8804). Clientes en este proceso.
import { spawn } from 'node:child_process'; import { readFileSync } from 'node:fs'; import { ROOT, S, input } from './ce.mjs';
const srv = spawn('node', [`${ROOT}/packages/server/src/index.ts`], { env: { ...process.env, PORT: '8804' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => srv.stdout.once('data', r)); const cpu = () => { const f = readFileSync(`/proc/${srv.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+f[11] + +f[12]) * 10; };
let bytes = 0, frames = 0; const all = [], gaps = [];
const conn = (first) => new Promise((res) => { const w = new WebSocket('ws://localhost:8804/ws'); w.binaryType = 'arraybuffer'; let l = 0; w.onopen = () => w.send(JSON.stringify(first)); w.onmessage = (e) => { if (typeof e.data === 'string') { const m = JSON.parse(e.data); if (m.t === 'welcome') { all.push(w); res(m); } } else { bytes += e.data.byteLength; frames++; const n = performance.now(); if (l) gaps.push(n - l); l = n; } }; });
for (let r = 0; r < 50; r++) { const { code } = await conn({ t: 'create', name: 'a' }); for (let i = 0; i < 3; i++) await conn({ t: 'join', name: 'b', code }); all.at(-1).send('{"t":"start"}'); }
let q = 0; const id = setInterval(() => { q++; all.forEach((w, i) => w.send(S.encodeInput(input({ seq: q, mx: Math.round(Math.cos(q / 20 + i) * 127), my: Math.round(Math.sin(q / 17 + i) * 127), buttons: 1 | (q % 30 === i % 30 ? 2 : 0) | (q % 9 === 0 ? 8 : 0), ax: Math.round(Math.cos(i + q / 9) * 200), ay: Math.round(Math.sin(i + q / 9) * 200) })))); }, 1000 / 30);
await new Promise((r) => setTimeout(r, 65_000)); // llega a la noche 1
bytes = frames = gaps.length = 0; const c0 = cpu(), t0 = performance.now(); await new Promise((r) => setTimeout(r, 25_000)); const s = (performance.now() - t0) / 1000;
gaps.sort((a, b) => a - b); console.log({ fase: 'noche 1', cpuServidor: ((cpu() - c0) / s / 10).toFixed(1) + '% de un núcleo', rssMB: Math.round(+readFileSync(`/proc/${srv.pid}/statm`, 'utf8').split(' ')[1] * 4 / 1024), bytesMedios: Math.round(bytes / frames), snapshotsPorS: Math.round(frames / s), esperado: 3000, intervaloMs: { p50: gaps[gaps.length >> 1].toFixed(1), p99: gaps[Math.floor(gaps.length * 0.99)].toFixed(1), max: gaps.at(-1).toFixed(1) } });
clearInterval(id); srv.kill(); process.exit(0);
