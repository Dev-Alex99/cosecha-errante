// Mejora de +15 % velocidad y honda 8->6 ticks que solo conoce el servidor (PLAYER es un const global que stepMover lee en ambos lados).
import { S } from './ce.mjs'; import { sim } from './05-netsim.mjs';
const { GameHost, PLAYER } = S; const base = { speed: PLAYER.speed, fireCooldown: PLAYER.fireCooldown };
const o = { rtt: 150, jit: 30, loss: 0 }; console.log('igual en ambos lados   ', JSON.stringify(sim(o).resumen.correccion_px));
const step = GameHost.prototype.step; GameHost.prototype.step = function () { Object.assign(PLAYER, { speed: 110, fireCooldown: 6 }); try { return step.call(this); } finally { Object.assign(PLAYER, base); } };
console.log('solo en el servidor     ', JSON.stringify(sim(o).resumen.correccion_px));
