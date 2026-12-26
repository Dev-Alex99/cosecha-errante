import { S, load } from './ce.mjs';
const { World, GameHost, Phase, decodeInput, encodeInput } = S;
console.log('## C1 una munición que al impactar suelta metralla: ¿sobrevive la metralla?');
{ const w = new World(1); w.addPlayer(0); w.start(); w.spawnEnemy(5, 0, 90); const h = w.hurtEnemy.bind(w); let shot = 0;
  w.hurtEnemy = (e, ...a) => { h(e, ...a); if (!shot++) for (let i = 0; i < 6; i++) w.shoot(1, 0, e.x + 40, e.y, i, 300, 30, 5); };
  w.shoot(0, 0, 0, 70, Math.PI / 2, 320, 20, 10); for (let i = 0; i < 10 && !shot; i++) w.step(); console.log('metralla creada: 6; proyectiles vivos justo después:', w.projectiles.length); }
console.log('## C2 pestaña oculta 20 s de noche (rAF parado, el socket sigue recibiendo)');
{ globalThis.document = { hidden: false }; const { Game } = await load('packages/client/src/game.ts');
  const host = new GameHost(2, () => 4); host.join(); host.join(); host.start(); const w = host.world; w.day = 3; w.clock = S.DAY_TICKS - 1;
  const link = { sendInput: (i) => host.input(1, decodeInput(encodeInput(i))), send() {}, update() {} };
  const g = new Game(link, { screenToWorld: () => ({ x: 0, y: 0 }), render() {}, effect() {}, hurtShake() {} }, { update() {}, banner() {} }, { crop: 0, sample: () => ({ mx: 0, my: 0, buttons: 0 }) });
  g.welcome(1, 2); let downs = 0, was = false; const t = (frame) => { if (frame) { g.frame(1 / 30); } w.players.get(0).invuln = 9; w.beastHp = Math.max(w.beastHp, 240); const o = host.step(); if (o) g.receive(o.get(1)); const d = w.players.get(1).downed; if (d && !was) downs++; was = d; };
  for (let i = 0; i < 60; i++) t(true); document.hidden = true; for (let i = 0; i < 600; i++) t(false); document.hidden = false; for (let i = 0; i < 5; i++) t(true);
  console.log({ caidasMientrasOculta: downs, buffer: g.buffer.length, retrasoRenderTicksAlVolver: +(g.latest.tick - g.renderTick).toFixed(1), errorPosicion: +Math.hypot(g.mover.x - w.players.get(1).mover.x, g.mover.y - w.players.get(1).mover.y).toFixed(2), eventosAcumulados: g.queued.length }); }
