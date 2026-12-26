import { S, input, load } from './ce.mjs';
const { World, GameHost, Phase, Stage, EnemyKind, ENEMIES, CROPS, Btn, encodeSnapshot, decodeSnapshot, nightBudget, NIGHT_TICKS, PLAYER } = S;
const t = (name, f) => { console.log(`\n## ${name}`); try { f(); } catch (e) { console.log('LANZA', e.constructor.name + ':', e.message); } };
const world = (n = 1) => { const w = new World(7); for (let i = 0; i < n; i++) w.addPlayer(i); w.start(); return w; };

t('A1 kind de enemigo en 4 bits (1.0 necesita 8 parásitos + 10 despiertas + 3 jefes = 21)', () => {
  const w = world(); w.spawnEnemy(0, 10, 90); w.enemies[0].kind = 18;
  const e = [...decodeSnapshot(encodeSnapshot(w)).enemies.values()][0];
  console.log('enviado kind=18 sin windup ->', { kind: e.kind, windup: e.windup });
});
t('A2 >255 enemigos: el contador u8 da la vuelta (bichos con force=true se saltan MAX_ENEMIES)', () => {
  const w = world(); w.night = true; w.plots[3] = { stage: 3, crop: 2, t: 10 };
  for (const n of [255, 256, 300]) {
    w.enemies = []; for (let i = 0; i < n; i++) w.spawnEnemy(3, -120, 60, true);
    w.projectiles = []; w.pickups = []; w.events = [];
    try { const s = decodeSnapshot(encodeSnapshot(w)); console.log(n, '->', { enemies: s.enemies.size, shots: s.shots.size, pickups: s.pickups.size, events: s.events.length }); }
    catch (e) { console.log(n, '-> LANZA', e.message); }
  }
});
t('A3 ¿cuántos enemigos vivos se alcanzan de verdad dejando crecer 24 bancales sin matar nada?', () => {
  const w = world(4); let max = 0;
  for (let i = 0; i < 30 * 60 * 30; i++) {
    w.beastHp = 240; w.food = 60; w.distance = 0;
    for (const p of w.plots) if (p.stage === 0) { p.stage = Stage.Growing; p.crop = i % 3; p.t = 0; }
    w.step(); w.events.length = 0; max = Math.max(max, w.enemies.length);
  }
  console.log('máximo en 30 min:', max);
});
t('A4 parásito nuevo añadido al final de EnemyKind (id 6): se trata como planta despierta', () => {
  ENEMIES.push({ name: 'Babosa', hp: 30, speed: 20, radius: 7, damage: 5, cost: 1 });
  const w = world(); const e = w.spawnEnemy(6, 10, 90);
  try { w.hurtEnemy(e, 999, 1, 0, 0, 0); } finally { ENEMIES.pop(); }
});
t('A5 cultivo nuevo (id 3) solo en datos: snapshot desalineado, porque decode lee 3 stocks fijos', () => {
  const w = world(); w.stock.push(5);
  const s = decodeSnapshot(encodeSnapshot(w));
  console.log({ stock: s.stock, players: s.players.length, enemies: s.enemies.size, plots0: s.plots[0] });
});
t('A6 en el lobby se puede vaciar el almacén (applyInput no mira la fase)', () => {
  const h = new GameHost(2, () => 1); h.join(); h.join();
  let q = 0;
  for (let i = 0; i < 600; i++) { h.input(1, input({ seq: ++q, buttons: Btn.Use, crop: i < 300 ? 0 : i < 450 ? 1 : 2 })); h.step(); }
  console.log('fase', h.world.phase, 'stock antes [6,3,1] ->', h.world.stock); h.start(); console.log('tras start ->', h.world.stock);
});
t('A7 presupuesto de noche: lo previsto frente a lo que cabe (sin matar nada / matando todo)', () => {
  for (const players of [1, 4]) for (const day of [1, 2, 3, 4, 6, 8, 12, 16]) {
    const run = (kill) => {
      const w = world(players); w.day = day; w.night = false; w.clock = S.DAY_TICKS - 1; let spawned = 0; const seen = new Set();
      for (let i = 0; i < NIGHT_TICKS; i++) {
        w.beastHp = 240; w.food = 60; w.distance = 0; w.step(); w.events.length = 0;
        for (const e of w.enemies) if (!seen.has(e.id)) { seen.add(e.id); spawned += ENEMIES[e.kind].cost; }
        if (kill) w.enemies = [];
      }
      return Math.round(spawned);
    };
    console.log({ players, day, presupuesto: Math.round(nightBudget(day, players)), gastadoMatandoTodo: run(true), gastadoSinMatar: run(false) });
  }
});
t('A8 nextId compartido: ids gastados por minuto y minutos hasta dar la vuelta', () => {
  const w = world(4); const ids = () => w['nextId'];
  let used = 0, last = ids(), q = 0;
  for (let i = 0; i < 30 * 60; i++) { q++;
    w.stock = [99, 99, 99]; w.beastHp = 240; w.food = 60;
    for (let p = 0; p < 4; p++) w.applyInput(p, input({ seq: q, buttons: Btn.Fire | Btn.Use, crop: 0 }));
    w.step(); w.events.length = 0; const n = ids(); used += (n - last + 65535) % 65535; last = n; }
  console.log({ idsPorMinuto: used, minutosHastaVuelta: +(65535 / used).toFixed(1) });
});
