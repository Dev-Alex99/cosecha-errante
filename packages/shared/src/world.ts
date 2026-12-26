import {
  ARENA_RX,
  ARENA_RY,
  AWAKENED_MULT,
  BEAST,
  DAY_TICKS,
  DT,
  LOOT_CHANCE,
  MAX_ENEMIES,
  MOUTH,
  NIGHT,
  NIGHT_TICKS,
  PEBBLE,
  PLAYER,
  PLOTS,
  RESTLESS_MULT,
  Stage,
  sec,
} from './config.ts';
import {
  CHILI_CONE,
  CROPS,
  Crop,
  ENEMIES,
  EnemyKind,
  LOOT,
  PARASITES,
  SHOTS,
  isCrop,
  slingshot,
  type CropKind,
  type EnemyDef,
  type ShotBirth,
} from './content/index.ts';
import {
  Ev,
  NO_OWNER,
  Phase,
  type Enemy,
  type GameEvent,
  type Pickup,
  type Player,
  type Plot,
  type Projectile,
} from './entities.ts';
import {
  Btn,
  Did,
  clampToArena,
  createMover,
  launchFlight,
  stepFlight,
  stepMover,
  type PlayerInput,
} from './movement.ts';

export class World {
  tick = 0;
  phase: number = Phase.Lobby;
  day = 1;
  night = false;
  clock = 0;
  beastHp: number = BEAST.hp;
  food: number = BEAST.foodStart;
  distance = 0;
  stock: number[] = CROPS.map((crop) => crop.start);
  readonly players = new Map<number, Player>();
  readonly plots: Plot[] = PLOTS.map(() => ({ stage: Stage.Empty, crop: 0, t: 0 }));
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  /** Solo cosméticos: el cliente los usa para sonido y partículas. */
  events: GameEvent[] = [];

  /** Of the players who left this game. Whoever enters next takes one, so leaving never heals nor revives. */
  private readonly bodies: Player[] = [];
  private nextId = 1;
  private spawnBudget = 0;
  private spawnTimer = 0;
  private rngState: number;

  constructor(seed = 1) {
    this.rngState = seed >>> 0 || 1;
  }

  // ---------------------------------------------------------------- jugadores

  addPlayer(id: number): Player {
    const left = this.bodies.pop();
    const p: Player = left ? { ...left, id, kills: 0, moving: false, absent: false } : this.createPlayer(id);
    this.changeTeam(() => this.players.set(id, p));
    return p;
  }

  private createPlayer(id: number): Player {
    const angle = (id / 4) * Math.PI * 2 + Math.PI / 4;
    return {
      id,
      mover: createMover(Math.cos(angle) * 44, Math.sin(angle) * 44),
      aim: 0,
      crop: 0,
      hp: PLAYER.hp,
      invuln: 0,
      interactCd: 0,
      downed: false,
      downT: 0,
      revive: 0,
      moving: false,
      absent: false,
      kills: 0,
    };
  }

  removePlayer(id: number): void {
    const p = this.players.get(id);
    if (p && this.phase === Phase.Playing) this.bodies.push(p);
    this.changeTeam(() => this.players.delete(id));
  }

  /** Use it through `GameHost`. The player stays frozen as they were: coming back neither heals nor revives. */
  setAbsent(id: number, absent: boolean): void {
    const p = this.players.get(id);
    if (!p || p.absent === absent) return;
    // Movement only advances with inputs, so nothing else would end these.
    p.moving = false;
    p.mover.dashT = 0;
    this.changeTeam(() => (p.absent = absent));
  }

  /** Players who are really playing. Whatever depends on the size of the team counts these, not the seats. */
  activePlayers(): number {
    let n = 0;
    for (const p of this.players.values()) if (!p.absent) n++;
    return n;
  }

  /** What is left of the night adapts to whoever has to survive it. */
  private changeTeam(change: () => void): void {
    const before = nightBudget(this.day, this.activePlayers());
    change();
    this.spawnBudget *= nightBudget(this.day, this.activePlayers()) / before;
  }

  start(): void {
    if (this.phase === Phase.Lobby) this.phase = Phase.Playing;
  }

  applyInput(id: number, input: PlayerInput): void {
    const p = this.players.get(id);
    if (!p || p.absent) return;
    p.crop = isCrop(input.crop) ? input.crop : Crop.Corn;
    p.moving = input.mx !== 0 || input.my !== 0;
    if (p.downed) {
      p.moving = false;
      return;
    }

    const m = p.mover;
    const did = stepMover(m, input, canUseCrop(this, p.crop));
    p.aim = Math.atan2(input.ay - m.y, input.ax - m.x);

    if (did & Did.Dash) {
      p.invuln = Math.max(p.invuln, PLAYER.dashInvuln);
      this.emit(Ev.Dash, m.x, m.y, id);
    }
    if (did & Did.Fire) {
      this.shoot(slingshot(p.aim), id, m.x, m.y);
      this.emit(Ev.Shoot, m.x, m.y, id);
    }
    if (did & Did.Use) {
      this.stock[p.crop]--;
      CROPS[p.crop].use(this, p, input);
    }
    if (input.buttons & Btn.Interact && p.interactCd === 0) this.interact(p);
  }

  /** Una sola tecla: alimenta, planta, riega o cosecha según lo que tengas cerca. */
  private interact(p: Player): void {
    if (this.phase !== Phase.Playing) return;
    const { x, y } = p.mover;

    if (Math.hypot(x - MOUTH.x, y - MOUTH.y) < MOUTH.r) {
      if (this.stock[p.crop] > 0 && this.food < BEAST.foodMax - 1) {
        this.stock[p.crop]--;
        this.food = Math.min(BEAST.foodMax, this.food + CROPS[p.crop].food);
        p.interactCd = PLAYER.interactCooldown;
        this.emit(Ev.Feed, MOUTH.x + 20, MOUTH.y, p.crop);
      }
      return;
    }

    const best = nearestPlot(this.plots, x, y);
    if (best < 0) return;

    const plot = this.plots[best],
      pos = PLOTS[best];
    p.interactCd = PLAYER.interactCooldown;
    if (plot.stage === Stage.Empty) {
      plot.stage = Stage.Dry;
      plot.crop = p.crop;
      plot.t = 0;
      this.emit(Ev.Plant, pos.x, pos.y, plot.crop);
    } else if (plot.stage === Stage.Dry) {
      plot.stage = Stage.Growing;
      plot.t = 0;
      this.emit(Ev.Water, pos.x, pos.y, plot.crop);
    } else {
      this.stock[plot.crop] += CROPS[plot.crop].yield * (plot.stage === Stage.Restless ? RESTLESS_MULT : 1);
      this.emit(Ev.Harvest, pos.x, pos.y, plot.crop);
      plot.stage = Stage.Empty;
      plot.t = 0;
    }
  }

  hurtPlayer(p: Player, damage: number): void {
    if (!vulnerable(p)) return;
    p.hp -= damage;
    p.invuln = PLAYER.hurtInvuln;
    this.emit(Ev.PlayerHurt, p.mover.x, p.mover.y, p.id);
    if (p.hp <= 0) {
      p.hp = 0;
      p.downed = true;
      p.downT = 0;
      p.revive = 0;
      this.emit(Ev.Down, p.mover.x, p.mover.y, p.id);
    }
  }

  // --------------------------------------------------------------- simulación

  step(): void {
    this.tick++;
    this.stepPlayers();
    this.stepProjectiles();
    if (this.phase !== Phase.Playing) return;
    this.stepClock();
    this.stepPlots();
    this.stepSpawns();
    this.stepEnemies();
    this.stepPickups();
    this.stepBeast();
  }

  private stepPlayers(): void {
    for (const p of this.players.values()) {
      if (p.absent) continue;
      if (p.invuln > 0) p.invuln--;
      if (p.interactCd > 0) p.interactCd--;
      if (!p.downed) {
        if (!this.night) p.hp = Math.min(PLAYER.hp, p.hp + PLAYER.dayRegenPerSec * DT);
        continue;
      }
      let helped = false;
      for (const o of this.players.values()) {
        if (o.downed || o.absent) continue;
        if (Math.hypot(o.mover.x - p.mover.x, o.mover.y - p.mover.y) < PLAYER.reviveRange) helped = true;
      }
      p.revive = helped ? p.revive + 1 : Math.max(0, p.revive - 1);
      p.downT++;
      const alone = p.downT >= PLAYER.selfReviveTicks;
      if (p.revive >= PLAYER.reviveTicks || alone) {
        if (alone && p.revive < PLAYER.reviveTicks) this.hurtBeast(PLAYER.selfReviveBeastCost);
        p.downed = false;
        p.hp = PLAYER.hp / 2;
        p.invuln = sec(1.5);
        this.emit(Ev.Revive, p.mover.x, p.mover.y, p.id);
      }
    }
  }

  private stepClock(): void {
    this.clock++;
    if (this.clock < (this.night ? NIGHT_TICKS : DAY_TICKS)) return;
    this.clock = 0;
    this.night = !this.night;
    if (this.night) {
      this.spawnBudget = nightBudget(this.day, this.activePlayers());
      this.spawnTimer = 0;
      this.emit(Ev.Night, 0, 0, this.day);
    } else {
      this.day++;
      this.emit(Ev.Dawn, 0, 0, this.day);
    }
  }

  private stepPlots(): void {
    for (let i = 0; i < this.plots.length; i++) {
      const plot = this.plots[i];
      if (plot.stage < Stage.Growing) continue;
      plot.t++;
      const def = CROPS[plot.crop];
      if (plot.stage === Stage.Growing && plot.t >= def.grow) {
        plot.stage = Stage.Ripe;
        plot.t = 0;
      } else if (plot.stage === Stage.Ripe && plot.t >= def.ripe) {
        plot.stage = Stage.Restless;
        plot.t = 0;
      } else if (plot.stage === Stage.Restless && plot.t >= def.restless) {
        plot.stage = Stage.Empty;
        plot.t = 0;
        this.spawnEnemy(def.awakened, PLOTS[i].x, PLOTS[i].y, true);
        this.emit(Ev.Awaken, PLOTS[i].x, PLOTS[i].y, plot.crop);
      }
    }
  }

  private stepSpawns(): void {
    if (this.spawnBudget <= 0 || --this.spawnTimer > 0) return;
    // Reparte el presupuesto en oleadas durante el primer 70% de la noche.
    const left = Math.max(1, NIGHT_TICKS * 0.7 - this.clock);
    this.spawnTimer = Math.max(8, Math.min(sec(3), left / this.spawnBudget));
    const { kind, def } = parasiteFor(this.day, this.random());
    this.spawnBudget -= def.cost;
    const a = this.random() * Math.PI * 2;
    this.spawnEnemy(kind, Math.cos(a) * ARENA_RX, Math.sin(a) * ARENA_RY);
  }

  spawnEnemy(kind: EnemyKind, x: number, y: number, force = false): Enemy | null {
    if (this.enemies.length >= MAX_ENEMIES && !force) return null;
    const hp = ENEMIES[kind].hp * (1 + 0.15 * Math.max(0, this.activePlayers() - 1));
    const e: Enemy = {
      id: this.id(),
      kind,
      x,
      y,
      hp,
      maxHp: hp,
      kx: 0,
      ky: 0,
      windup: 0,
      cooldown: sec(0.7),
      charge: 0,
      dx: 0,
      dy: 0,
      burn: 0,
      hurt: 0,
      lastHitBy: NO_OWNER,
    };
    this.enemies.push(e);
    return e;
  }

  private stepEnemies(): void {
    const list = this.enemies;
    for (const e of list) {
      if (e.hp <= 0) continue;
      if (e.cooldown > 0) e.cooldown--;
      if (e.hurt > 0) e.hurt--;
      if (e.burn > 0) {
        e.burn--;
        e.hp -= CHILI_CONE.burnPerSec * DT;
        if (e.hp <= 0) {
          this.killEnemy(e);
          continue;
        }
      }
      e.x += e.kx * DT;
      e.y += e.ky * DT;
      e.kx *= 0.8;
      e.ky *= 0.8;
      ENEMIES[e.kind].think(this, e);
      if (!ENEMIES[e.kind].flies) clampToArena(e, 2);
    }
    // Separación: con el tope de 48 enemigos, O(n²) son ~1100 pares.
    const radii = list.map((e) => ENEMIES[e.kind].radius);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i],
          b = list[j];
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const min = radii[i] + radii[j];
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2),
          push = ((min - d) / d) * 0.25;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
    this.enemies = list.filter((e) => e.hp > 0);
  }

  nearestPlayer(x: number, y: number): { p: Player | null; d: number } {
    let p: Player | null = null,
      d = Infinity;
    for (const q of this.players.values()) {
      if (q.downed || q.absent) continue;
      const k = Math.hypot(q.mover.x - x, q.mover.y - y);
      if (k < d) {
        d = k;
        p = q;
      }
    }
    return { p, d };
  }

  hurtEnemy(e: Enemy, damage: number, dx: number, dy: number, knock: number, by: number): void {
    if (e.hp <= 0) return;
    const d = Math.hypot(dx, dy) || 1;
    e.hp -= damage;
    e.hurt = 4;
    e.kx += (dx / d) * knock;
    e.ky += (dy / d) * knock;
    if (by !== NO_OWNER) e.lastHitBy = by;
    this.emit(Ev.Hit, e.x, e.y, Math.min(255, Math.round(damage)));
    if (e.hp <= 0) this.killEnemy(e);
  }

  private killEnemy(e: Enemy): void {
    e.hp = 0;
    this.emit(Ev.Kill, e.x, e.y, e.kind);
    const killer = this.players.get(e.lastHitBy);
    if (killer) killer.kills++;
    const def = ENEMIES[e.kind];
    if (def.family === 'awakened') {
      const n = CROPS[def.crop].yield * AWAKENED_MULT;
      for (let i = 0; i < n; i++) this.dropPickup(def.crop, e.x, e.y);
    } else if (def.family === 'parasite' && this.random() < LOOT_CHANCE)
      this.dropPickup(LOOT[Math.floor(this.random() * LOOT.length)], e.x, e.y);
  }

  private dropPickup(crop: CropKind, x: number, y: number): void {
    const a = this.random() * Math.PI * 2,
      r = 6 + this.random() * 14;
    const pk = { id: this.id(), crop, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, life: sec(25) };
    clampToArena(pk, 8);
    this.pickups.push(pk);
  }

  private stepPickups(): void {
    this.pickups = this.pickups.filter((pk) => {
      const { p, d } = this.nearestPlayer(pk.x, pk.y);
      if (p && d < 10) {
        this.stock[pk.crop]++;
        this.emit(Ev.Pickup, pk.x, pk.y, pk.crop);
        return false;
      }
      if (p && d < 48) {
        const v = (170 * DT) / d;
        pk.x += (p.mover.x - pk.x) * v;
        pk.y += (p.mover.y - pk.y) * v;
      }
      return --pk.life > 0;
    });
  }

  private stepProjectiles(): void {
    this.projectiles = this.projectiles.filter((s) => {
      stepFlight(s);
      const def = SHOTS[s.kind];
      if (def.land) {
        if (s.life > 0) return true;
        def.land(this, s);
        return false;
      }
      if (s.owner === NO_OWNER) {
        for (const p of this.players.values()) {
          if (!vulnerable(p)) continue;
          if (Math.hypot(p.mover.x - s.x, p.mover.y - s.y) < PLAYER.radius + 3) {
            this.hurtPlayer(p, s.damage);
            return false;
          }
        }
      } else {
        for (const e of this.enemies) {
          // +3 de cortesía: el cliente ve a los enemigos con ~100 ms de retraso.
          if (e.hp > 0 && Math.hypot(e.x - s.x, e.y - s.y) < ENEMIES[e.kind].radius + PEBBLE.radius + 3) {
            this.hurtEnemy(e, s.damage, s.vx, s.vy, 70, s.owner);
            return false;
          }
        }
      }
      return s.life > 0;
    });
  }

  hurtBeast(damage: number): void {
    if (this.phase !== Phase.Playing) return;
    this.beastHp = Math.max(0, this.beastHp - damage);
    if (this.beastHp === 0) this.phase = Phase.Lost;
  }

  private stepBeast(): void {
    this.food = Math.max(0, this.food - BEAST.foodPerSec * DT);
    if (this.food === 0) this.hurtBeast(BEAST.starvingHpPerSec * DT);
    this.distance += this.walkSpeed() * DT;
    if (this.distance >= BEAST.journey && this.phase === Phase.Playing) this.phase = Phase.Won;
  }

  walkSpeed(): number {
    if (this.phase !== Phase.Playing || this.food <= 0) return 0;
    return this.food > BEAST.wellFed ? BEAST.wellFedSpeed : 1;
  }

  shoot(birth: ShotBirth, owner: number, x: number, y: number): void {
    const { kind, damage } = birth;
    this.launch({ kind, owner, damage, ...launchFlight(birth, x, y) });
  }

  launch(shot: Omit<Projectile, 'id'>): void {
    this.projectiles.push({ id: this.id(), ...shot });
  }

  defOf(e: Enemy): EnemyDef {
    return ENEMIES[e.kind];
  }

  emit(type: number, x: number, y: number, a: number): void {
    if (this.events.length < 200) this.events.push({ type, x, y, a });
  }

  private id(): number {
    this.nextId = (this.nextId % 65535) + 1;
    return this.nextId;
  }

  /** mulberry32: aleatoriedad con semilla, para que las pruebas sean repetibles. */
  private random(): number {
    this.rngState = (this.rngState + 0x6d2b79f5) >>> 0;
    let t = this.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

/** Parcela sobre la que actuaría la tecla de interactuar, o -1. El cliente la usa para dar pistas. */
export function nearestPlot(plots: readonly { stage: number }[], x: number, y: number): number {
  let best = -1,
    bestD: number = PLAYER.interactRange;
  for (let i = 0; i < PLOTS.length; i++) {
    // Lo que está creciendo no admite acciones: se busca la siguiente parcela.
    if (plots[i].stage === Stage.Growing) continue;
    const d = Math.hypot(PLOTS[i].x - x, PLOTS[i].y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

const vulnerable = (p: Player): boolean => !p.absent && !p.downed && p.invuln === 0;

/** Crops are only spent in a game under way. The client predicts with this same rule. */
export function canUseCrop(w: { phase: number; stock: readonly number[] }, crop: number): boolean {
  return w.phase === Phase.Playing && w.stock[crop] > 0;
}

/** Who comes on that night for that draw, from 0 to 1. */
function parasiteFor(day: number, draw: number): (typeof PARASITES)[number] {
  return PARASITES.findLast(({ def: { arrives } }) => day >= arrives.day && draw > arrives.over) ?? PARASITES[0];
}

/** Presupuesto de enemigos de cada noche. */
export function nightBudget(day: number, players: number): number {
  return (NIGHT.base + day * NIGHT.perDay) * (1 + NIGHT.perExtraPlayer * Math.max(0, players - 1));
}
