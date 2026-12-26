/**
 * Bots de estrategia para medir el bucle central. No dependen de nada salvo de packages/shared/src.
 * CE_SRC=/ruta/a/packages/shared/src node <script>.ts   (por defecto, el repo)
 */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const SRC = resolve(process.env.CE_SRC ?? new URL('../../../packages/shared/src', import.meta.url).pathname);
export const S: any = await import(pathToFileURL(SRC + '/index.ts').href);
const RULES = S.RULES ?? { barn: Infinity };
const { BEAST, Btn, CROPS, ENEMIES, EnemyKind, Ev, MOUTH, NIGHT, PLOTS, Phase, PLAYER, PEBBLE, Stage, World, BOMB, CHILI_CONE } = S;
const TPS = 30;

export interface Policy {
  pebble: boolean;                       // usa la honda
  ammo: 'never' | 'smart' | 'spam';      // cultivos como munición
  harvest: 'ripe' | 'restless' | 'awaken' | 'adapt';  // adapt: apuesta de día con el almacén servido; cosecha ya si hay prisa o anochece
  feed: 'none' | 'min' | 'full';         // min: solo para no pararse; full: mantener >70 (velocidad +35 %)
  mix: number[];                         // cultivos que planta, en ciclo
  plots: number;                         // parcelas que trabaja el equipo (0 = ignora la granja)
  reserve?: number;                      // comida que «smart» no dispara (20 por defecto)
  still?: boolean;                       // no se mueve ni actúa: ausente
  solo?: boolean;                        // no se coordina: no reparte parcelas ni turnos de comida
  turnos?: boolean;                      // con solo: sí se turnan para alimentar
  relay?: boolean;                       // riega lo que plantó el compañero (y al revés)
  heartOnly?: boolean;                   // solo defiende, no toca granja ni alimenta
}
export const BASE: Policy = { pebble: true, ammo: 'smart', harvest: 'ripe', feed: 'full', mix: [0, 1, 2], plots: 24 };

/** Limitaciones humanas. react: ticks hasta percibir un enemigo; aim: error en rad; pause: ticks muertos tras cada acción de granja; dodge: prob. de esquivar un golpe avisado. */
export interface Skill { react: number; aim: number; pause: number; dodge: number }
export const SKILL: Record<string, Skill> = {
  novato: { react: 24, aim: 0.17, pause: 18, dodge: 0.25 },
  medio: { react: 12, aim: 0.09, pause: 9, dodge: 0.6 },
  experto: { react: 6, aim: 0.04, pause: 3, dodge: 0.9 },
};

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const adiff = (a: number, b: number) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

export type Doing = 'combate' | 'granja' | 'alimentar' | 'reanimar' | 'recoger' | 'nada';

export class Bot {
  doing: Doing = 'nada';
  private r: () => number;
  private seen = new Map<number, number>();
  private aimErr = 0; private wait = 0; private feeding = false; private seq = 0;
  private dodgeRoll = new Map<number, boolean>();
  id: number; pol: Policy; skill: Skill;
  constructor(id: number, pol: Policy, skill: Skill, seed: number) { this.id = id; this.pol = pol; this.skill = skill; this.r = rng(seed * 31 + id * 977 + 5); }

  input(w: any, p: any, team: Bot[]): any {
    const { x, y } = p.mover, pol = this.pol, sk = this.skill;
    const inp = { seq: ++this.seq, mx: 0, my: 0, ax: Math.round(x + 10), ay: Math.round(y), buttons: 0, crop: p.crop };
    this.doing = 'nada';
    if (pol.still || p.downed) return inp;
    const go = (tx: number, ty: number, stop = 6) => {
      const d = Math.hypot(tx - x, ty - y); if (d <= stop) return true;
      inp.mx = Math.round(((tx - x) / d) * 127); inp.my = Math.round(((ty - y) / d) * 127); return false;
    };
    if (w.tick % 9 === 0) this.aimErr = (this.r() + this.r() - 1) * 1.6 * sk.aim;
    if (this.wait > 0) this.wait--;

    // --- percepción
    const foes: { e: any; d: number }[] = [];
    for (const e of w.enemies) {
      let t = this.seen.get(e.id); if (t === undefined) { t = w.tick; this.seen.set(e.id, t!); }
      if (w.tick - t! >= sk.react) foes.push({ e, d: Math.hypot(e.x - x, e.y - y) });
    }
    if (this.seen.size > 400) { const live = new Set(w.enemies.map((e: any) => e.id)); for (const k of this.seen.keys()) if (!live.has(k)) this.seen.delete(k); }

    // --- disparo (independiente del movimiento)
    let target: any = null, best = Infinity;
    for (const { e, d } of foes) {
      const atHeart = Math.hypot(e.x, e.y) < 60 ? -70 : 0;
      const s = d + atHeart + (e.kind === EnemyKind.Locust ? -15 : 0);
      if (d < 200 && s < best) { best = s; target = e; }
    }
    const aimAt = (tx: number, ty: number) => {
      const d = Math.hypot(tx - x, ty - y), a = Math.atan2(ty - y, tx - x) + this.aimErr;
      inp.ax = Math.round(x + Math.cos(a) * d); inp.ay = Math.round(y + Math.sin(a) * d);
    };
    if (target) {
      aimAt(target.x, target.y);
      if (pol.pebble) { inp.buttons |= Btn.Fire; this.doing = 'combate'; }
      if (pol.ammo !== 'never' && p.mover.useCd === 0) this.useAmmo(w, p, foes, target, inp, aimAt);
    }

    // --- supervivencia
    let threat: any = null, td = Infinity;
    for (const { e, d } of foes) {
      const danger = e.kind === EnemyKind.Pumpkin ? 60 : e.kind === EnemyKind.Chili ? 50 : 34;
      if (d < danger && d - danger < td) { td = d - danger; threat = e; }
    }
    for (const s of w.projectiles) {
      if (s.owner !== 255) continue;
      const d = Math.hypot(s.x - x, s.y - y); if (d > 55) continue;
      if (!this.dodgeRoll.has(s.id)) this.dodgeRoll.set(s.id, this.r() < sk.dodge);
      if (!this.dodgeRoll.get(s.id)) continue;
      const v = Math.hypot(s.vx, s.vy), cross = ((x - s.x) * s.vy - (y - s.y) * s.vx) / v, along = ((x - s.x) * s.vx + (y - s.y) * s.vy) / v;
      if (along > 0 && Math.abs(cross) < 14) { const k = cross >= 0 ? 1 : -1; go(x + (s.vy / v) * k * 40, y - (s.vx / v) * k * 40, 0); return inp; }
    }
    if (threat) {
      const key = threat.id * 7 + (threat.windup > 0 ? 1 : 0);
      if (!this.dodgeRoll.has(key)) this.dodgeRoll.set(key, this.r() < sk.dodge);
      if (this.dodgeRoll.size > 500) this.dodgeRoll.clear();
      go(2 * x - threat.x - x * 0.15, 2 * y - threat.y - y * 0.15, 0);
      if (threat.windup > 0 && this.dodgeRoll.get(key)) inp.buttons |= Btn.Dash;
      this.doing = 'combate'; return inp;
    }

    const active = team.filter((b) => !b.pol.still && w.players.has(b.id));
    const workers = active.filter((b) => !b.pol.heartOnly);
    // --- compañero caído: acude el más cercano
    for (const o of w.players.values()) {
      if (!o.downed || o === p || o.downT < sk.react) continue;
      const near = active.filter((b) => !w.players.get(b.id).downed).sort((a, b) => dist(w, a, o) - dist(w, b, o))[0];
      if (near === this) { go(o.mover.x, o.mover.y, 14); this.doing = 'reanimar'; return inp; }
    }
    // --- defender el corazón
    const siege = foes.filter(({ e }) => Math.hypot(e.x, e.y) < 70 || e.kind === EnemyKind.Tick).length;
    const guards = active.indexOf(this) < Math.ceil(active.length / 2);
    if (siege > 0 && (guards || siege > 6)) { if (!go(0, 0, 90)) { this.doing = 'combate'; return inp; } }

    // --- alimentar
    if (!pol.heartOnly && pol.feed !== 'none') {
      const mine = (pol.solo && !pol.turnos) || workers.length > 0 && workers.reduce((a, b) => (dist2(w, b, MOUTH) < dist2(w, a, MOUTH) ? b : a)) === this;
      const [lo, hi] = pol.feed === 'full' ? [82, 97] : [14, 40];
      const val = CROPS.map((c: any, i: number) => (w.stock[i] > 0 ? c.food * (i === 2 ? 1.5 : 1) * Math.min(4, w.stock[i]) : 0));
      const has = w.stock.some((n: number) => n > 0);
      const urgent = pol.harvest !== 'awaken' && w.food > 35 && w.plots.some((q: any, i: number) => q.stage === Stage.Restless && Math.hypot(PLOTS[i].x - x, PLOTS[i].y - y) < 150);
      if (!this.feeding && mine && w.food < lo && has && !urgent) this.feeding = true;
      if (this.feeding && (w.food >= hi || !has)) this.feeding = false;
      if (this.feeding) {
        inp.buttons &= ~Btn.Use; inp.crop = val.indexOf(Math.max(...val)); this.doing = 'alimentar';
        if (go(MOUTH.x, MOUTH.y, 24) && this.wait === 0) { inp.buttons |= Btn.Interact; this.wait = Math.ceil(sk.pause / 2); }
        return inp;
      }
    }
    // --- recoger lo que cae (si cabe)
    const total = w.stock[0] + w.stock[1] + w.stock[2], room = total < RULES.barn;
    let pk: any = null, pd = 110;
    if (room) for (const q of w.pickups) { const d = Math.hypot(q.x - x, q.y - y); if (d < pd) { pd = d; pk = q; } }
    if (pk) { go(pk.x, pk.y, 2); this.doing = 'recoger'; return inp; }
    // --- granja
    if (!pol.heartOnly && pol.plots > 0) {
      const k = workers.indexOf(this), n = workers.length;
      let bi = -1, bs = Infinity;
      const left = (w.night ? S.NIGHT_TICKS : S.DAY_TICKS) - w.clock, foodStock = CROPS.reduce((a: number, c: any, i: number) => a + c.food * w.stock[i], 0);
      // Cosecha ya si falta comida/munición o si la inquietud caería en plena noche; si no, espera.
      let mineRipe = 0;
      for (let j = 0; j < Math.min(pol.plots, PLOTS.length); j++) if (Math.floor((j * n) / Math.min(pol.plots, PLOTS.length)) === k && w.plots[ORDER[j]].stage >= Stage.Ripe) mineRipe++;
      const harvestNow = mineRipe > 2 || w.food < 45 || foodStock < 30 || total < Math.min(RULES.barn, 16) * 0.4 || (!w.night && left < 20 * TPS) || (w.night && left > 8 * TPS);
      const P = Math.min(pol.plots, PLOTS.length);
      for (let j = 0; j < P; j++) {
        const i = ORDER[j], st = w.plots[i].stage, own = Math.floor((j * n) / P);
        if (!pol.solo && own !== (pol.relay && n > 1 && st === Stage.Dry ? (k ^ 1) % n : k)) continue;
        if (st === Stage.Growing) continue;
        if (st === Stage.Ripe && (pol.harvest === 'adapt' ? !harvestNow || !room : pol.harvest !== 'ripe')) continue;
        if (st === Stage.Restless && pol.harvest === 'awaken') continue;
        const pr = st === Stage.Restless ? 0 : st === Stage.Ripe ? 40 : st === Stage.Dry ? 60 : 75;
        const v = pr + Math.hypot(PLOTS[i].x - x, PLOTS[i].y - y);
        if (v < bs) { bs = v; bi = i; }
      }
      if (bi >= 0) {
        this.doing = 'granja';
        if (w.plots[bi].stage === Stage.Empty) { inp.buttons &= ~Btn.Use; inp.crop = pol.mix[(bi + w.day) % pol.mix.length]; }
        // La tecla actúa sobre la parcela más cercana: hay que acercarse de verdad.
        if (go(PLOTS[bi].x, PLOTS[bi].y, 5) && this.wait === 0) { inp.buttons |= Btn.Interact; this.wait = sk.pause; }
        return inp;
      }
    }
    // --- acercarse a plantas despiertas o parásitos fuera de alcance
    if (foes.length && !target) { const f = foes.reduce((a, b) => (b.d < a.d ? b : a)); go(f.e.x, f.e.y, 150); this.doing = 'combate'; }
    return inp;
  }

  private useAmmo(w: any, p: any, foes: any[], target: any, inp: any, aimAt: any) {
    const { x, y } = p.mover, st = w.stock, spam = this.pol.ammo === 'spam' || st[0] + st[1] + st[2] >= RULES.barn - 2; // granero casi lleno: gastar es gratis
    // «smart» guarda comida para la bestia (pol.reserve)
    const reserve = CROPS.reduce((a: number, c: any, i: number) => a + c.food * st[i], 0) - (this.pol.feed === 'none' ? 0 : this.pol.reserve ?? 20);
    const can = (i: number) => st[i] > 0 && (spam || reserve >= CROPS[i].food);
    let best = 0, act: null | (() => void) = null;
    if (can(2)) for (const { e, d } of foes) {
      if (d > BOMB.range) continue;
      let dmg = 0; for (const f of foes) if (Math.hypot(f.e.x - e.x, f.e.y - e.y) < BOMB.radius) dmg += Math.min(f.e.hp, BOMB.damage);
      if (dmg > Math.max(best, spam ? 0 : 70)) { best = dmg; act = () => { inp.crop = 2; aimAt(e.x, e.y); }; }
    }
    const a = Math.atan2(target.y - y, target.x - x);
    if (can(1)) {
      let dmg = 0; for (const { e, d } of foes) if (d < CHILI_CONE.range && Math.abs(adiff(Math.atan2(e.y - y, e.x - x), a)) < CHILI_CONE.halfAngle) dmg += Math.min(e.hp, 44);
      if (dmg > Math.max(best, spam ? 0 : 38)) { best = dmg; act = () => { inp.crop = 1; aimAt(target.x, target.y); }; }
    }
    if (can(0)) {
      let dmg = 0; for (const { e, d } of foes) if (d < 170 && Math.abs(adiff(Math.atan2(e.y - y, e.x - x), a)) < 0.22) dmg += Math.min(e.hp, Math.min(66, 1000 / Math.max(d, 15)));
      if (dmg > Math.max(best, spam ? 0 : 24)) { best = dmg; act = () => { inp.crop = 0; aimAt(target.x, target.y); }; }
    }
    if (act) { act(); inp.buttons |= Btn.Use; }
  }
}
const dist = (w: any, b: Bot, o: any) => { const m = w.players.get(b.id).mover; return Math.hypot(m.x - o.mover.x, m.y - o.mover.y); };
const dist2 = (w: any, b: Bot, o: any) => { const pl = w.players.get(b.id); return pl.downed ? 1e9 : Math.hypot(pl.mover.x - o.x, pl.mover.y - o.y) + b.id * 0.01; };
// Orden de uso de bancales: primero los cercanos a la boca (x>0). Se recalcula si cambia PLOTS.
let ORDER: number[] = [];
export const refreshOrder = () => { ORDER = [...PLOTS.keys()].sort((a, b) => Number(PLOTS[a].x < 0) - Number(PLOTS[b].x < 0) || a - b); };
refreshOrder();

export interface Minute {
  enemies: number; threatHp: number; food: number; stockFood: number; beastHp: number;
  busy: Record<Doing, number>; ticks: number; spawnedHp: number; fast: number;
}
export interface Result {
  won: boolean; s: number; hp: number; downs: number; kills: number; awakened: number; eaten: number;
  heart: number; starve: number; self: number; playerDmg: number; byWasp: number; byPlant: number; byTick: number;
  dmgPebble: number; dmgCrop: number; dmgPlant: number;
  used: number[]; fed: number[]; harvested: number[]; stockEnd: number; minutes: Minute[]; idle: number; stall: number;
}

export interface Opts { policies: Policy[]; skill?: Skill; seed: number; maxS?: number; byPhase?: boolean }
export function run(o: Opts): Result {
  const w: any = new World(o.seed), sk = o.skill ?? SKILL.medio;
  const team = o.policies.map((p, i) => { w.addPlayer(i); return new Bot(i, p, sk, o.seed); });
  w.start();
  const R: Result = { won: false, s: 0, hp: 0, downs: 0, kills: 0, awakened: 0, eaten: 0, heart: 0, starve: 0, self: 0, playerDmg: 0, byWasp: 0, byPlant: 0, byTick: 0,
    dmgPebble: 0, dmgCrop: 0, dmgPlant: 0, used: [0, 0, 0], fed: [0, 0, 0], harvested: [0, 0, 0], stockEnd: 0, minutes: [], idle: 0, stall: 0 };
  const orig = w.hurtEnemy;
  w.hurtEnemy = function (e: any, dmg: number, dx: number, dy: number, k: number, by: number) {
    const real = Math.max(0, Math.min(e.hp, dmg));
    if (by === 255) R.dmgPlant += real; else if (k === 70 && dmg <= PEBBLE.damage) R.dmgPebble += real; else R.dmgCrop += real;
    return orig.call(this, e, dmg, dx, dy, k, by);
  };
  const spawn = w.spawnEnemy; let spawnedHp = 0;
  w.spawnEnemy = function (...a: any[]) { const e = spawn.apply(this, a); if (e) { spawnedHp += e.hp; if (e.kind >= EnemyKind.Corn) R.awakened++; } return e; };
  const hb = w.hurtBeast; let starving = false;
  w.hurtBeast = function (d: number) { if (d < 1) R.starve += d; else if (d === PLAYER.selfReviveBeastCost) R.self += d; else R.heart += d; return hb.call(this, d); };
  const hp = w.hurtPlayer;
  w.hurtPlayer = function (q: any, d: number) {
    if (!q.downed && q.invuln === 0) { R.playerDmg += d; if (d === ENEMIES[1].damage) R.byWasp += d; else if (d === ENEMIES[0].damage && !w.enemies.some((e: any) => e.kind === EnemyKind.Corn)) R.byTick += d; else R.byPlant += d; }
    return hp.call(this, q, d);
  };
  const max = (o.maxS ?? 900) * TPS;
  while (w.phase === Phase.Playing && w.tick < max) {
    const m = o.byPhase ? (w.day - 1) * 2 + (w.night ? 1 : 0) : Math.floor(w.tick / (60 * TPS));
    const M = (R.minutes[m] ??= { enemies: 0, threatHp: 0, food: 0, stockFood: 0, beastHp: 0, ticks: 0, spawnedHp: 0, fast: 0, busy: { combate: 0, granja: 0, alimentar: 0, reanimar: 0, recoger: 0, nada: 0 } });
    for (const b of team) {
      const p = w.players.get(b.id); if (!p) continue;
      const before = [...w.stock], food0 = w.food;
      w.applyInput(b.id, b.input(w, p, team));
      if (!b.pol.still) M.busy[b.doing]++;
      for (let i = 0; i < 3; i++) if (w.stock[i] < before[i]) { if (w.food > food0) R.fed[i]++; else R.used[i]++; }
    }
    spawnedHp = 0;
    w.step();
    M.ticks++; M.spawnedHp += spawnedHp; M.enemies += w.enemies.length; M.food += w.food; M.beastHp += w.beastHp;
    for (const e of w.enemies) M.threatHp += e.hp;
    M.stockFood += CROPS.reduce((a: number, c: any, i: number) => a + c.food * w.stock[i], 0);
    if (w.walkSpeed() > 1) M.fast++; if (w.walkSpeed() === 0) R.stall++;
    for (const e of w.events) { if (e.type === Ev.Eaten) R.eaten++; else if (e.type === Ev.Down) R.downs++; else if (e.type === Ev.Harvest) R.harvested[e.a]++; }
    w.events.length = 0;
  }
  R.won = w.phase === Phase.Won; R.s = w.tick / TPS; R.hp = w.beastHp; R.stall /= TPS;
  for (const p of w.players.values()) R.kills += p.kills;
  R.stockEnd = CROPS.reduce((a: number, c: any, i: number) => a + c.food * w.stock[i], 0);
  let idle = 0, tot = 0; for (const M of R.minutes) for (const [k, v] of Object.entries(M.busy)) { tot += v; if (k === 'nada') idle += v; }
  R.idle = tot ? idle / tot : 1;
  return R;
}

/** SEED0=100000 usa semillas que no se vieron al afinar. */
const SEED0 = Number(process.env.SEED0 ?? 0);
export function many(policies: Policy[], n = 200, skill = SKILL.medio): Result[] {
  return Array.from({ length: n }, (_, i) => run({ policies, seed: (i + SEED0) * 7919 + 1, skill }));
}
export const mean = (rs: Result[], f: (r: Result) => number) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
export const win = (rs: Result[]) => mean(rs, (r) => (r.won ? 100 : 0));

/** Umbral: multiplicador de VIDA de los parásitos al que la estrategia gana el 50 %. Mide fuerza aunque la victoria esté saturada
 *  (se usa la vida y no el número porque el juego limita a 48 enemigos y ~3,75 apariciones/s). Tope: 8. */
export function threshold(policies: Policy[], n = 40, skill = SKILL.medio): number {
  const hp0 = [0, 1, 2].map((i) => ENEMIES[i].hp); let lo = 0, hi = 8;
  const at = (m: number) => { hp0.forEach((h, i) => { ENEMIES[i].hp = h * m; }); const v = win(many(policies, n, skill)); hp0.forEach((h, i) => { ENEMIES[i].hp = h; }); return v; };
  if (at(0.05) < 50) return 0;
  for (let it = 0; it < 6; it++) { const m = it === 0 ? 1.5 : (lo + hi) / 2; if (at(m) >= 50) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
export const team = (n: number, p: Partial<Policy> = {}): Policy[] => Array.from({ length: n }, () => ({ ...BASE, ...p }));
export const pad = (rows: (string | number)[][]) => { const W = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length))); return rows.map((r) => '| ' + r.map((c, i) => String(c).padEnd(W[i])).join(' | ') + ' |').join('\n'); };
export const f1 = (x: number) => (Math.round(x * 10) / 10).toString();
