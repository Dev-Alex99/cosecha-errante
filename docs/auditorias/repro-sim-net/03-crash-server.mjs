// Arranca SU PROPIO servidor en 8801, tiene una sala jugando, y un segundo cliente anónimo manda 1 mensaje.
import { spawn } from 'node:child_process';
import { ROOT } from './ce.mjs';
const srv = spawn('node', [`${ROOT}/packages/server/src/index.ts`], { env: { ...process.env, PORT: '8801' }, stdio: ['ignore', 'pipe', 'pipe'] });
let err = ''; srv.stderr.on('data', (d) => (err += d)); srv.on('exit', (c) => { console.log('SERVIDOR MUERTO, código', c, '\n' + err.split('\n').filter((l) => /Error|rooms\.ts/.test(l)).slice(0, 4).join('\n')); });
await new Promise((r) => srv.stdout.once('data', r));
const open = () => new Promise((r) => { const w = new WebSocket('ws://localhost:8801/ws'); w.onopen = () => r(w); });
const victim = await open(); victim.onclose = () => console.log('la víctima pierde la conexión'); victim.send('{"t":"create","name":"Ana"}');
await new Promise((r) => setTimeout(r, 300));
const evil = await open(); evil.send('{"t":"join","code":{"toString":null,"valueOf":null}}');
await new Promise((r) => setTimeout(r, 700));
if (srv.exitCode === null) { console.log('sigue vivo'); srv.kill(); }
process.exit(0);
