import { S, input, load } from './ce.mjs';
const { Phase, Btn, encodeInput } = S;
const { RoomManager } = await load('packages/server/src/rooms.ts');
let now = 0;
class C { json = []; bin = 0; last = null; send(d) { if (typeof d === 'string') this.json.push(JSON.parse(d)); else { this.bin++; this.last = d; } } pending() { return 0; } close() { this.closed = true; }
  get(t) { return this.json.findLast((m) => m.t === t); } }
const say = (m, c, o) => m.onText(c, JSON.stringify(o));
const t = (name, f) => { console.log(`\n## ${name}`); try { f(); } catch (e) { console.log('LANZA', e.constructor.name + ':', e.message); } };
const room = (n) => { const m = new RoomManager(() => now); const cs = Array.from({ length: n }, () => new C()); say(m, cs[0], { t: 'create', name: 'A' }); const code = cs[0].get('welcome').code; for (const c of cs.slice(1)) say(m, c, { t: 'join', name: 'x', code }); return { m, cs, code, r: m.rooms.get(code) }; };

t('B1 un solo mensaje de texto lanza dentro del manejador (sin try/catch => muere el proceso)', () => {
  const m = new RoomManager(); m.onText(new C(), '{"t":"join","code":{"toString":null,"valueOf":null}}');
});
t('B2 una excepción en una sala detiene el paso de las demás', () => {
  const { m, r } = room(1); const c2 = new C(); say(m, c2, { t: 'create', name: 'B' });
  r.host.world.step = () => { throw new Error('bug de contenido en la sala 1'); };
  for (let i = 0; i < 4; i++) try { m.step(); } catch (e) { console.log('paso', i, 'lanza:', e.message); }
  console.log('snapshots recibidos por la sala 2 en 4 pasos:', c2.bin);
});
t('B3 recargar la página en sala llena: la sesión solo vive en memoria', () => {
  const { m, cs, code } = room(4); now = 0; m.onClose(cs[3]);
  const f5 = new C(); say(m, f5, { t: 'join', name: 'x', code }); console.log('F5 y volver a entrar con el código ->', f5.json.at(-1));
  for (now = 10_000; ; now += 10_000) { m.sweep(); const c = new C(); say(m, c, { t: 'join', name: 'x', code }); if (c.get('welcome')) break; }
  console.log('hay sitio de nuevo a los', now / 1000, 's (barrido cada 10 s)'); now = 0;
});
t('B4 quien se va (botón Salir o corte) deja un cuerpo 45 s que cuesta vida a la bestia', () => {
  for (const leaves of [false, true]) {
    let cost = 0, downs = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { m, cs, r } = room(2); const w = r.host.world; r.host.start(); w['rngState'] = seed;
      w.day = 3; w.clock = S.DAY_TICKS - 1; w.players.get(0).mover.x = -250; w.players.get(0).mover.y = 0;
      // Aísla el coste: los parásitos no muerden el corazón (vida repuesta), solo se cuenta selfReviveBeastCost.
      if (leaves) m.onClose(cs[1]);
      if (leaves === false) r.host.leave(1);
      let was = false;
      for (let i = 0; i < 45 * 30; i++) { w.players.get(0).invuln = 9; w.food = 60; w.distance = 0; w.beastHp = 240; m.step();
        const p = w.players.get(1); if (!p) continue; if (p.downed && !was) downs++; if (was && !p.downed && p.downT >= S.PLAYER.selfReviveTicks) cost += S.PLAYER.selfReviveBeastCost; was = p.downed; }
    }
    console.log(leaves ? 'desconectado (asiento retenido 45 s)' : 'expulsado al instante', { caidasPorNoche: downs / 20, vidaBestiaPerdidaPorNoche: cost / 20, de: 240 });
  }
});
t('B5 200 salas de un solo cliente bloquean el servidor para todos', () => {
  now = 0; const m = new RoomManager(() => now); for (let i = 0; i < 200; i++) { const c = new C(); say(m, c, { t: 'create', name: 'x' }); m.onClose(c); }
  const legit = new C(); say(m, legit, { t: 'create', name: 'Ana' }); console.log('Ana ->', legit.json.at(-1), 'sin mantener ningún socket abierto');
  now = 44_000; m.sweep(); console.log('salas a los 44 s:', m.rooms.size); now = 0;
});
t('B6 adivinar códigos: sin límite de intentos por conexión', () => {
  const m = new RoomManager(); for (let i = 0; i < 50; i++) say(m, new C(), { t: 'create', name: 'x' });
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', atk = new C(); atk.send = (d) => { atk.l = d; };
  const t0 = performance.now(); let n = 0; do { n++; let code = ''; for (let i = 0; i < 4; i++) code += A[Math.random() * 32 | 0]; m.onText(atk, `{"t":"join","code":"${code}"}`); } while (!atk.l.includes('roster') && n < 2e6);
  console.log({ intentos: n, ms: Math.round(performance.now() - t0), nota: '50 salas; esperado ~21k intentos' });
});
t('B7 cualquiera puede empezar/reiniciar; start sin comprobar que haya nadie conectado', () => {
  const { m, cs, r } = room(2); say(m, cs[1], { t: 'start' }); console.log('invitado hace start -> fase', r.host.world.phase);
  r.host.world.phase = Phase.Won; say(m, cs[1], { t: 'restart' }); console.log('invitado hace restart en pantalla final -> fase', r.host.world.phase, '(los demás pierden el resumen)');
});
t('B8 jugador desconectado mientras corre: moving queda pegado', () => {
  const { m, cs, r } = room(2); r.host.start(); m.onBinary(cs[1], encodeInput(input({ seq: 1, mx: 127 }))); m.step(); m.onClose(cs[1]); for (let i = 0; i < 90; i++) m.step();
  console.log('3 s después del corte, moving =', r.host.world.players.get(1).moving);
});
t('B9 seq máximo: solo se bloquea a sí mismo hasta reconectar', () => {
  const { m, cs, r } = room(2); m.onBinary(cs[1], encodeInput(input({ seq: 0xffffffff, mx: 127 }))); m.step(); const x = r.host.world.players.get(1).mover.x; m.onBinary(cs[1], encodeInput(input({ seq: 1, mx: 127 }))); m.step(); console.log('se mueve después:', r.host.world.players.get(1).mover.x !== x);
});
t('B10 caer y volver a entrar con asiento nuevo = vida completa', () => {
  const { m, cs, code, r } = room(2); r.host.start(); const p = r.host.world.players.get(1); p.downed = true; p.hp = 0; m.onClose(cs[1]); const c = new C(); say(m, c, { t: 'join', name: 'x', code });
  const np = r.host.world.players.get(c.get('welcome').id); console.log('nuevo asiento', np.id, 'hp', np.hp, '| jugadores que cuentan para el presupuesto nocturno:', r.host.world.players.size, '(2 reales)');
});
