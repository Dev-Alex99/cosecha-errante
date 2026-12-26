// Red que se queda muda sin cerrar el socket (cambio de wifi, túnel, portátil suspendido): RemoteLink real contra un proxy TCP que deja de reenviar.
import { spawn } from 'node:child_process';
import net from 'node:net';
import { ROOT, load } from './ce.mjs';
const srv = spawn('node', [`${ROOT}/packages/server/src/index.ts`], { env: { ...process.env, PORT: '8802' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => srv.stdout.once('data', r));
let mute = false;
const proxy = net.createServer((c) => { const u = net.connect(8802); let dead = false; const old = !mute;
  c.on('data', (d) => { if (!(old && mute)) u.write(d); }); u.on('data', (d) => { if (!(old && mute)) c.write(d); });
  // Si el servidor corta, el cliente tampoco se entera: los FIN se pierden igual que los datos.
  u.on('close', () => { if (!(old && mute)) c.destroy(); }); c.on('close', () => u.destroy()); c.on('error', () => {}); u.on('error', () => {}); }).listen(8803);
globalThis.location = { protocol: 'http:', host: 'localhost:8803' };
const { RemoteLink } = await load('packages/client/src/net.ts');
const link = new RemoteLink(); const t0 = performance.now(); const at = () => ((performance.now() - t0) / 1000).toFixed(1) + 's';
let last = 0, muted = 0; link.onSnapshot = () => (last = performance.now()); link.onStatus = (s) => console.log(at(), 'estado:', s); link.onMessage = (m) => console.log(at(), m.t);
link.open({ t: 'create', name: 'Ana' });
setTimeout(() => { mute = true; muted = performance.now(); console.log(at(), '--- la red enmudece'); }, 2000);
setTimeout(() => { console.log(at(), `sin snapshots desde hace ${((performance.now() - last) / 1000).toFixed(1)} s y el cliente no ha hecho nada`); srv.kill(); process.exit(0); }, 62_000);
