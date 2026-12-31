import { BEAST, Difficulty, MAX_ENEMIES, PLAYER, PLOTS_OPEN, ROUTE, roomIn, sec, type Route } from './config.ts';
import {
  Biome,
  CROPS,
  ENEMIES,
  armourOf,
  canBeHit,
  type BiomeId,
  type BoonId,
  type CropKind,
  type EnemyDef,
  type EnemyKind,
  type GuestId,
  type ShotBirth,
  type UpgradeId,
} from './content/index.ts';
import { Chronicle } from './chronicle.ts';
import { MINDS } from './content/minds/index.ts';
import { pierces } from './content/minds/onion.ts';
import {
  Deed,
  Ev,
  Leg,
  NO_OWNER,
  Phase,
  type Enemy,
  type GameEvent,
  type Pickup,
  type Player,
  type Plot,
  type Launched,
  type Projectile,
} from './entities.ts';
import { isOver, isStop } from './journey.ts';
import { withinLayer } from './layers.ts';
import { clampToArena, launchFlight, type PlayerInput } from './movement.ts';
import { mix } from './random.ts';
import { resume, type Journey } from './saved.ts';
import { hush } from './song.ts';
import { computeShell, type ShellStats } from './shell.ts';
import { computeStats, type PlayerStats } from './stats.ts';
import { stepAssaults } from './systems/assaults.ts';
import { isContent, stepBeast } from './systems/beast.ts';
import { stepBoons } from './systems/boons.ts';
import { stepEnemies } from './systems/enemies.ts';
import { dropPickup, stepPickups, stepSpoils, type Spoils } from './systems/pickups.ts';
import { act, createPlayer, hurt, stepPlayers, vulnerable } from './systems/players.ts';
import { emptyPlot, scald, stepPlots } from './systems/plots.ts';
import { stepProjectiles } from './systems/projectiles.ts';
import { offerUpgrade } from './systems/sap.ts';
import { isSunrise, landsOf, roadsOf, stepStop } from './systems/stretches.ts';
import { stepSunrise } from './systems/sunrise.ts';
import {
  anywhere,
  changeTeam,
  createWave,
  hatch,
  layNests,
  leaves,
  lifeOf,
  stepClock,
  stepSpawns,
  type Wave,
} from './systems/spawns.ts';
import type { Tale } from './tale.ts';
import { hypot } from './hypot.ts';
import { USUAL_SEEDS, firstStock, inOrder, isSeeds, type Seeds } from './seeds.ts';
import { RUINS, type Village } from './village.ts';

/**
 * The state of a game and the order of a tick. Each step is in systems/, and what only one crop or enemy does, in
 * content/.
 */
export class World {
  tick = 0;
  phase: number = Phase.Lobby;
  day = 1;
  /** Which part of the journey this is, from 0 to `STRETCHES` - 1, and the day on which it started. */
  stretch = 0;
  since = 1;
  night = false;
  clock = 0;
  /**
   * Ticks that the last night has gone on after the length of any other, because its boss still stands: it gets angrier
   * with them. In the third stretch each one counts for more (`LAST_NIGHT.angrier`).
   */
  overtime = 0;
  /**
   * At the village, the ticks that are left since most of the team is ready and since all of it is, or 0, and those that
   * the clock has jumped because of it.
   */
  hurry = { most: 0, all: 0, jumped: 0 };
  difficulty: Difficulty = Difficulty.Normal;
  route: Route = ROUTE;
  /** Where the team chose to go from the first village. Null if it did not, and then the seed says it: see `landsOf`. */
  turn: BiomeId | null = null;
  /** Where the beast walks in this stretch. */
  biome: BiomeId = Biome.Forest;
  beastHp: number = BEAST.hp;
  food: number = BEAST.foodStart;
  /** Whether it is content with what it has: see `BEAST.content`. */
  content = isContent(BEAST.foodStart, false);
  /** Ticks that the beast will still hurry for. */
  haste = 0;
  /** Those that the beast goes on crying for, without hunger. */
  tearful = 0;
  distance = 0;
  leg: Leg = Leg.Road;
  /** Collected by the team since the start: see `SAP`. */
  sap = 0;
  /** What the team has chosen for the shell. `computeShell` says what it changes. */
  boons: readonly BoonId[] = [];
  /** What the team can choose now: one of these. Nothing when there is nothing to choose. */
  choice: BoonId[] = [];
  /** Whether chance decided the last one: as many had asked for another, or nobody for any. */
  luck = false;
  /** Plants that will still get compost this day. */
  compost = 0;
  /** What the group has rebuilt, also in other journeys. `handOver` and `withRelic` make the next one. */
  village: Village = RUINS;
  /** The crops that the beast carries. The others stay at home. */
  seeds: Seeds = USUAL_SEEDS;
  stock: number[] = firstStock(USUAL_SEEDS);
  /** Units of each crop that are in the store under the ice: they take room, but nobody can use them. */
  iced: number[] = CROPS.map(() => 0);
  /** The lanterns that the ice has put out, by their place in `LANTERNS`. */
  dimmed: readonly number[] = [];
  readonly players = new Map<number, Player>();
  /** Those that are open, in the order of `PLOTS`. */
  readonly plots: Plot[] = Array.from({ length: PLOTS_OPEN[0] }, emptyPlot);
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  /** What the bosses that have just died will leave, see `SPOILS`. `yields`: units of each crop. */
  spoils: Spoils[] = [];
  /** Solo cosméticos: el cliente los usa para sonido y partículas. */
  events: GameEvent[] = [];

  /** Of the players who are not in this game any more, whoever has been away the longest first. Each one waits in its seat. */
  private readonly bodies: Player[] = [];
  private readonly wave: Wave = createWave();
  private readonly pages = new Chronicle();
  /** For what they do once it is over, while the sun comes up: it is not told. */
  private readonly blank = new Chronicle();
  private nextId = 1;
  /** What the game was made from: only what must not depend on how it is played reads it. */
  readonly seed: number;
  private rngState: number;

  constructor(seed = 1) {
    this.seed = seed;
    this.rngState = seed >>> 0 || 1;
  }

  /** What will be told of this journey. It is a method because it is no part of the state of the game: see hash.ts. */
  chronicle(): Chronicle {
    return isOver(this) ? this.blank : this.pages;
  }
  tale(): Tale {
    return this.pages.tell();
  }

  // --------------------------------------------- what changes a game from outside

  addPlayer(id: number): Player {
    const at = this.bodies.findIndex((body) => body.id === id),
      [left] = at < 0 ? [] : this.bodies.splice(at, 1);
    const p: Player = left
      ? { ...left, id, kills: 0, moving: false, absent: false, vote: null, road: null, ready: false }
      : createPlayer(id);
    // They may have left at the village, and the beast has gone on since.
    if (this.leg !== Leg.Village) clampToArena(p.mover, PLAYER.radius);
    this.changeTeam(() => this.players.set(id, p));
    this.chronicle().sit(id);
    // As many as the team has opened, also while nobody was in that body.
    offerUpgrade(this, p);
    return p;
  }

  removePlayer(id: number): void {
    const p = this.players.get(id);
    if (p && (this.phase === Phase.Playing || this.isResumed())) this.bodies.push(p);
    this.changeTeam(() => this.players.delete(id));
    this.pages.leave(id, isOver(this));
  }

  /** Use it through `GameHost`. The player stays frozen as they were: coming back neither heals nor revives. */
  setAbsent(id: number, absent: boolean): void {
    const p = this.players.get(id);
    if (!p || p.absent === absent) return;
    // Movement only advances with inputs, so nothing else would end these.
    p.moving = false;
    p.mover.dashT = 0;
    hush(this, p);
    this.changeTeam(() => (p.absent = absent));
  }

  /** Players who are really playing. Whatever depends on the size of the team counts these, not the seats. */
  activePlayers(): number {
    let n = 0;
    for (const p of this.players.values()) if (!p.absent) n++;
    return n;
  }

  /** The night adapts to whoever has to survive it. */
  private changeTeam(change: () => void): void {
    changeTeam(this, this.wave, change);
  }

  /** Before the game starts or once it has ended, for the next one. A journey that goes on has its own. */
  setDifficulty(difficulty: Difficulty): void {
    if (this.phase !== Phase.Playing && !this.isResumed()) this.difficulty = difficulty;
  }

  /** When the difficulty can change, and for the same journey. */
  setSeeds(seeds: Seeds): void {
    if (this.phase === Phase.Playing || this.isResumed() || !isSeeds(seeds)) return;
    this.seeds = inOrder(seeds);
    // Of one that is over, what was left is still seen.
    if (this.phase === Phase.Lobby) this.stock = firstStock(this.seeds);
  }

  /** When the crops can, and for the same journey: who that player goes as. */
  setGuest(id: number, guest: GuestId): void {
    const p = this.players.get(id);
    if (p && this.phase !== Phase.Playing && !this.isResumed()) p.guest = guest;
  }

  /** Before the game starts. Nobody asks for it yet: it is for the bots, the tests and whoever starts another one. */
  setRoute(route: Route): void {
    if (this.phase === Phase.Lobby) this.route = route;
  }

  /** What the group had already rebuilt. Before the game starts. */
  setVillage(village: Village): void {
    if (this.phase === Phase.Lobby) this.village = village;
  }

  /** One that waited at the village goes on from there. Before the game starts, and before anybody comes in. */
  setJourney(journey: Journey): void {
    if (this.phase !== Phase.Lobby) return;
    resume(this, journey);
    for (const { id, hp, upgrades, offer, guest } of journey.players)
      this.bodies.push({ ...createPlayer(id), hp, downed: hp === 0, upgrades, offer: [...offer], guest });
  }

  /** It has not started, and it is not at its beginning: it goes on from the village. */
  isResumed(): boolean {
    return this.phase === Phase.Lobby && this.leg === Leg.Village;
  }

  /** Who has something in this journey, and then those who are not there now, whoever left first going first. */
  travellers(): readonly Player[] {
    return [...this.players.values(), ...this.bodies];
  }

  start(): void {
    if (this.phase !== Phase.Lobby) return;
    const goesOn = this.isResumed();
    this.phase = Phase.Playing;
    if (goesOn) return;
    this.pages.today(this);
    this.biome = landsOf(this)[this.stretch];
    layNests(this, this.wave);
  }

  /** Only one of those on offer: the order comes from the client. */
  takeUpgrade(id: number, upgrade: UpgradeId): void {
    const p = this.players.get(id);
    if (!p?.offer.includes(upgrade)) return;
    p.offer = [];
    p.upgrades = [...p.upgrades, upgrade];
    offerUpgrade(this, p);
  }

  /** What one player wants for the team, out of `choice`. The last one they say is the one that counts. */
  vote(id: number, boon: BoonId): void {
    const p = this.players.get(id);
    if (p && this.choice.includes(boon)) p.vote = boon;
  }

  /** At the village: where this player wants to go from there. The last one they say is the one that counts. */
  pointTo(id: number, road: BiomeId): void {
    const p = this.players.get(id);
    if (p && roadsOf(this).includes(road)) p.road = road;
  }

  /** At the village: for them, the beast can go on. They can change their mind until it does. */
  setReady(id: number, ready: boolean): void {
    const p = this.players.get(id);
    if (p && this.phase === Phase.Playing && this.leg === Leg.Village) p.ready = ready;
  }

  applyInput(id: number, input: PlayerInput): void {
    const p = this.players.get(id);
    if (p && !p.absent) act(this, p, input);
  }

  step(): void {
    this.tick++;
    stepPlayers(this);
    stepProjectiles(this);
    if (this.phase === Phase.Won || isSunrise(this)) stepSunrise(this);
    if (this.phase !== Phase.Playing) return;
    stepClock(this, this.wave);
    if (this.phase !== Phase.Playing) return;
    stepBoons(this);
    if (isStop(this)) stepStop(this);
    stepPlots(this);
    if (this.leg === Leg.LastNight) stepAssaults(this, this.wave);
    else stepSpawns(this, this.wave);
    stepEnemies(this);
    stepSpoils(this);
    stepPickups(this);
    stepBeast(this);
  }

  // ------------------------------------- what the systems and the content work with

  /** For the content, which cannot import the registry it is part of. */
  defOf(e: Enemy): EnemyDef {
    return ENEMIES[e.kind];
  }

  /** Those of a player, by their id. Of whoever is no longer in the game, the ones everybody starts with. */
  statsOf(id: number): PlayerStats {
    return computeStats(this.players.get(id)?.upgrades ?? [], this.players.get(id)?.guest);
  }

  shell(): Readonly<ShellStats> {
    return computeShell(this.boons, this.village);
  }

  /** Whom a blow can hit now. A weapon looks for them here, never in `enemies`. */
  targets(): Enemy[] {
    return this.enemies.filter(canBeHit);
  }

  nearestPlayer(x: number, y: number): { p: Player | null; d: number } {
    let p: Player | null = null,
      d = Infinity;
    for (const q of this.players.values()) {
      if (q.downed || q.absent) continue;
      const dx = q.mover.x - x,
        dy = q.mover.y - y;
      if (Math.abs(dx) >= d || Math.abs(dy) >= d) continue;
      const k = hypot(dx, dy);
      if (k < d) {
        d = k;
        p = q;
      }
    }
    return { p, d };
  }

  /** Units that still fit in the store. */
  room(): number {
    return roomIn(this.stock, roomIn(this.iced, this.shell().barn));
  }

  walkSpeed(): number {
    if (this.phase !== Phase.Playing || this.leg !== Leg.Road || this.food <= 0) return 0;
    return (this.food > BEAST.wellFed ? BEAST.wellFedSpeed : 1) * (this.haste > 0 ? BEAST.hasteSpeed : 1);
  }

  /** It is seen from `tick` on. */
  begin(p: Player, deed: Deed, crop: CropKind = p.crop, tick = this.tick): void {
    p.deed = deed;
    p.deedCrop = crop;
    p.deedAt = tick;
  }

  hurtPlayer(p: Player, damage: number): void {
    if (vulnerable(p)) hurt(this, p, damage);
  }

  /** `by`: what the end of the journey says that it was. */
  hurtBeast(damage: number, by?: EnemyKind | 'hunger' | 'alone'): void {
    if (this.phase !== Phase.Playing) return;
    if (by !== undefined) this.pages.hurt(this, Math.min(damage, this.beastHp), by);
    this.beastHp = Math.max(0, this.beastHp - damage);
    if (this.beastHp === 0) this.phase = Phase.Lost;
  }

  /** Null if there are already as many as the game allows. An awakening plant comes out anyway, with `force`. */
  spawnEnemy(kind: EnemyKind, x: number, y: number, force = false): Enemy | null {
    if (this.enemies.length >= MAX_ENEMIES && !force) return null;
    const def = ENEMIES[kind];
    const hp = lifeOf(this, this.wave, def);
    const e: Enemy = {
      id: this.newId(),
      kind,
      x,
      y,
      hp,
      maxHp: hp,
      kx: 0,
      ky: 0,
      state: Object.keys(def.states)[0],
      age: 0,
      cooldown: sec(0.7),
      brood: 0,
      dx: 0,
      dy: 0,
      alone: 0,
      burn: 0,
      embers: false,
      crying: 0,
      wept: 0,
      thorns: false,
      hurt: 0,
      lastHitBy: NO_OWNER,
    };
    this.enemies.push(e);
    return e;
  }

  /** The blow pushes it `knock` towards (dx, dy). One that does nothing is told with a 0. `by` is the player who gets the credit, or NO_OWNER. */
  hurtEnemy(e: Enemy, damage: number, dx: number, dy: number, knock: number, by: number): void {
    this.land(e, pierces(damage, armourOf(ENEMIES[e.kind], e.state), e), dx, dy, knock, by);
  }

  /** What is left of a blow once the armour has taken its share. */
  private land(e: Enemy, damage: number, dx: number, dy: number, knock: number, by: number): void {
    if (!canBeHit(e)) return;
    const def = ENEMIES[e.kind];
    if (damage <= 0) {
      this.emit(Ev.Hit, e.x, e.y, 0, e.kind);
      return;
    }
    const whole = damage;
    damage = withinLayer(def, e, damage);
    e.hp -= damage;
    e.hurt = 4;
    if (!def.rooted) {
      const d = hypot(dx, dy) || 1;
      e.kx += (dx / d) * knock;
      e.ky += (dy / d) * knock;
    }
    if (by !== NO_OWNER) e.lastHitBy = by;
    this.emit(damage < whole / 2 ? Ev.Dull : Ev.Hit, e.x, e.y, Math.min(255, Math.round(damage)), e.kind);
    MINDS[e.kind].struck?.(e, damage, by, this);
    if (e.hp <= 0) this.killEnemy(e);
  }

  /** The blow of an awakened plant, against which no armour does anything. */
  trample(e: Enemy, damage: number, dx: number, dy: number, knock: number): void {
    const { frail = 1 } = ENEMIES[e.kind].states[e.state];
    this.land(e, pierces(damage * frail, 0, e), dx, dy, knock, NO_OWNER);
  }

  killEnemy(e: Enemy): void {
    e.hp = 0;
    this.emit(Ev.Kill, e.x, e.y, e.kind);
    const killer = this.players.get(e.lastHitBy);
    if (killer) killer.kills++;
    this.chronicle().killed(this, e.kind);
    leaves(this, this.wave, e);
  }

  /** The lava gets to that plot: what has grown wakes up at once, and the rest burns. */
  scald(plot: number): void {
    scald(this, plot);
  }

  /** Somewhere over which they climb. */
  edge(): { x: number; y: number } {
    return anywhere(this);
  }

  /** The next one comes out of an open nest. */
  hatch(nest: Enemy): void {
    hatch(this, this.wave, nest);
  }

  dropPickup(crop: CropKind, x: number, y: number): void {
    dropPickup(this, crop, x, y);
  }

  /** Fires in a straight line. For any other start, `launch`. */
  shoot(birth: ShotBirth, owner: number, x: number, y: number): void {
    const { kind, damage } = birth;
    this.launch({ kind, owner, damage, hits: 1, ...launchFlight(birth, x, y) });
  }

  launch(shot: Launched): void {
    this.projectiles.push({ id: this.newId(), struck: 0, radius: 0, leaves: 0, ...shot });
  }

  emit(type: number, x: number, y: number, a: number, target = 0): void {
    if (this.events.length < 200) this.events.push({ type, x, y, a, target });
  }

  newId(): number {
    this.nextId = (this.nextId % 65535) + 1;
    return this.nextId;
  }

  /** Aleatoriedad con semilla, para que las pruebas sean repetibles. */
  random(): number {
    this.rngState = (this.rngState + 0x6d2b79f5) >>> 0;
    return mix(this.rngState);
  }
}
