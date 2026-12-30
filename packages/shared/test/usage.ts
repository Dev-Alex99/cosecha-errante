import {
  BEAST,
  BIOMES,
  Btn,
  CROPS,
  Crop,
  DT,
  ENEMIES,
  Ev,
  Leg,
  Nest,
  OFFERED,
  PEBBLE,
  PLAYER,
  Phase,
  Shot,
  Stage,
  type BiomeId,
  type Enemy,
  type PlayerInput,
  type Projectile,
  type UpgradeId,
  type World,
  sec,
} from '../src/index.ts';

/** What a team used in a game, and what it cost. Life, food and units, never actions, so that every number shows. */
export interface Usage {
  /** Life each weapon took from the enemies. `plants` is what the awakened ones trample. */
  damage: { sling: number; crops: number[]; plants: number };
  /** Units that entered the store by when the plant was harvested, and picked up from the ground. */
  harvested: { ripe: number; restless: number; ground: number };
  /** Units of each crop that were shot. */
  shot: number[];
  /** Units that vanished on the ground before anyone picked them up. */
  lost: number;
  /** Food that each crop gave to the beast. */
  fed: number[];
  /** Seconds it walked faster because of what it ate, and life that it got back. */
  haste: number;
  healed: number;
  /** Food left in the store at the end. */
  spare: number;
  /** Seconds the beast spent without food. */
  hungry: number;
  /** Part of the game, from 0 to 1, that it had more than half of the food that fits in it. */
  half: number;
  /** Life the enemies took from the players. */
  wounds: number;
  /** Seconds the players spent on the ground, all together. */
  down: number;
  downs: number;
  /** Life the beast lost to bites in the heart, and to players who got up without help. */
  bites: number;
  alone: number;
  /** Plants that woke up. */
  awakened: number;
  /** Most enemies at once. */
  crowd: number;
  /** Nests broken before the night. */
  nests: number;
  /** Sap collected, and upgrades taken by each player on average. */
  sap: number;
  upgrades: number;
  /** Of each upgrade, the part of the players who took it. */
  took: Readonly<Partial<Record<UpgradeId, number>>>;
  /**
   * Part of the time by day, from 0 to 1, that the players who are standing have been `STILL`: neither walking nor
   * pressing anything. And the part that they do something with someone else who also does, at less than `NEAR`.
   */
  idle: number;
  /** The same as `idle`, by night. */
  idleAtNight: number;
  together: number;
  /** Days spent in each biome, also the one that was not over, and where the last night fell. Null if none did. */
  days: number[];
  lastNight: BiomeId | null;
  /** Seconds the beast waited at the pass, until the last night fell or the game ended. */
  waited: number;
  /** What the last night was like. Null if it did not fall. */
  finale: Finale | null;
}

export interface Finale {
  /** Which night it was. */
  night: number;
  /** Seconds it lasted. */
  seconds: number;
  /** Enemies there were at once, on average, and the most. Shut nests do not count. */
  crowd: number;
  most: number;
  /** Part of it, from 0 to 1, without any, and part that the players who are standing were `STILL`. */
  quiet: number;
  idle: number;
  /** Life the beast and the players lost, and times these fell. */
  bites: number;
  wounds: number;
  downs: number;
}

/** Two of them fit on the same screen from much further: this is helping each other. */
const NEAR = 40;
/** Ticks. Less than that is only the pause between two actions. */
const STILL = sec(0.5);

type Weapon = 'sling' | 'plants' | number;
interface Share {
  weapon: Weapon;
  part: number;
}

type Seen = Pick<Enemy, 'kind' | 'x' | 'y' | 'hp' | 'burn'>;

/** The crop each shot comes from. The flame leaves no shot. */
const CROP_OF: Readonly<Record<number, number>> = {
  [Shot.Kernel]: Crop.Corn,
  [Shot.HardKernel]: Crop.Corn,
  [Shot.Bomb]: Crop.Pumpkin,
};

/**
 * Measures a game from what the world makes public, before and after each input and each tick, so that it does not
 * depend on how the simulation is built inside.
 */
export function measure(w: World): Usage {
  const usage: Usage = {
    damage: { sling: 0, crops: CROPS.map(() => 0), plants: 0 },
    harvested: { ripe: 0, restless: 0, ground: 0 },
    shot: CROPS.map(() => 0),
    lost: 0,
    fed: CROPS.map(() => 0),
    haste: 0,
    healed: 0,
    spare: 0,
    hungry: 0,
    half: 0,
    wounds: 0,
    down: 0,
    downs: 0,
    alone: 0,
    bites: 0,
    awakened: 0,
    crowd: 0,
    nests: 0,
    sap: 0,
    upgrades: 0,
    took: {},
    idle: 0,
    idleAtNight: 0,
    together: 0,
    days: Object.values(BIOMES).map(() => 0),
    lastNight: null,
    waited: 0,
    finale: null,
  };
  /** Ticks of all the players, by day and by night, and the last one at which each did something. */
  const day = { all: 0, idle: 0, together: 0 };
  const night = { all: 0, idle: 0 };
  const played = { all: 0, half: 0 };
  const active = new Map<number, number>();

  /** The enemies, the last time their life was counted. */
  let known = new Map<number, Seen>();
  /** Credits what each enemy lost since then. One that is no longer there lost all it had. */
  const credit = (sharesOf: (enemy: Seen) => Share[]): void => {
    const now = new Map<number, Seen>();
    for (const { id, kind, x, y, hp, burn } of w.enemies)
      if (kind !== Nest.Nest) now.set(id, { kind, x, y, hp: Math.max(0, hp), burn });
    for (const [id, enemy] of known) {
      const lost = enemy.hp - (now.get(id)?.hp ?? 0);
      if (lost <= 0) continue;
      const shares = sharesOf(enemy);
      const whole = total(shares.map(({ part }) => part));
      for (const { weapon, part } of shares) {
        if (typeof weapon === 'number') usage.damage.crops[weapon] += (lost * part) / whole;
        else usage.damage[weapon] += (lost * part) / whole;
      }
    }
    known = now;
  };

  const apply = w.applyInput.bind(w);
  w.applyInput = (id: number, input: PlayerInput) => {
    const p = w.players.get(id);
    if (input.mx !== 0 || input.my !== 0 || input.buttons !== 0) active.set(id, w.tick);
    const useCd = p?.mover.useCd ?? 0,
      units = total(w.stock),
      { food, beastHp } = w,
      stages = input.buttons & Btn.Interact ? w.plots.map(({ stage }) => stage) : [];
    apply(id, input);
    const shot = p !== undefined && p.mover.useCd > useCd;
    // Whatever is hurt before the next tick, the crop did it.
    if (shot) {
      usage.shot[p.crop]++;
      credit(() => [{ weapon: p.crop, part: 1 }]);
    }
    if (w.food > food) usage.fed[p!.crop] += w.food - food;
    usage.healed += w.beastHp - beastHp;
    const plot = stages.findIndex((stage, i) => stage >= Stage.Ripe && w.plots[i].stage === Stage.Empty);
    if (plot >= 0)
      usage.harvested[stages[plot] === Stage.Restless ? 'restless' : 'ripe'] += total(w.stock) - units + Number(shot);
  };

  let today = 0;
  const finale = { ticks: 0, crowd: 0, quiet: 0, all: 0, idle: 0 };
  const spend = (): void => {
    const here = [...w.players.values()].filter((p) => !p.absent && !p.downed);
    const busy = here.filter(({ id }) => w.tick - (active.get(id) ?? 0) < STILL).map(({ mover }) => mover);
    if (w.night) {
      night.all += here.length;
      night.idle += here.length - busy.length;
      if (w.leg === Leg.LastNight) {
        finale.all += here.length;
        finale.idle += here.length - busy.length;
      }
      usage.idleAtNight = night.idle / Math.max(1, night.all);
      return;
    }
    const beside = busy.filter((a) => busy.some((b) => a !== b && Math.hypot(a.x - b.x, a.y - b.y) < NEAR));
    day.all += here.length;
    day.idle += here.length - busy.length;
    day.together += beside.length;
    usage.idle = day.idle / Math.max(1, day.all);
    usage.together = day.together / Math.max(1, day.all);
  };

  const takeUpgrade = w.takeUpgrade.bind(w);
  w.takeUpgrade = (id, upgrade) => {
    takeUpgrade(id, upgrade);
    const team = [...w.players.values()];
    usage.upgrades = total(team.map(({ upgrades }) => upgrades.length)) / team.length;
    const took = (which: UpgradeId): number => team.filter((p) => p.upgrades.includes(which)).length / team.length;
    usage.took = Object.fromEntries(OFFERED.map((which) => [which, took(which)]));
  };

  const step = w.step.bind(w);
  w.step = () => {
    const playing = w.phase === Phase.Playing;
    const seen = w.events.length,
      units = total(w.stock);
    const shots: Projectile[] = [];
    for (const s of w.projectiles) if (w.players.has(s.owner)) shots.push({ ...s });
    const { beastHp } = w;
    const hurries = w.haste > 0 && w.walkSpeed() > 0;
    const dying = w.pickups.filter(({ life }) => life <= 1).map(({ id }) => id);
    spend();
    const falls = [...w.players.values()].map((p) => ({ p, hp: p.hp, downed: p.downed, revive: p.revive }));
    step();
    if (!playing) return;
    if (w.day !== today) usage.days[w.biome]++;
    today = w.day;
    if (w.night) usage.lastNight = w.biome;
    if (w.leg === Leg.Pass) usage.waited += DT;

    const flying = new Map(shots.length > 0 ? w.projectiles.map(({ id, struck }) => [id, struck]) : []);
    const landed = shots
      // Also those that go on after hurting somebody.
      .filter(({ id, struck }) => flying.get(id) !== struck)
      .map((s) => ({ ...s, x: s.x + s.vx * DT, y: s.y + s.vy * DT }));
    credit(({ x, y, kind, burn }) => {
      const hits = landed.filter((s) => {
        // A little more than the reach of a stone.
        const reach = s.kind === Shot.Bomb ? w.statsOf(s.owner).bombRadius : PEBBLE.radius + 5;
        return Math.hypot(s.x - x, s.y - y) < ENEMIES[kind].radius + reach;
      });
      // Several often land in the same tick: each one gets a part according to its strength.
      if (hits.some((s) => s.damage > 0))
        return hits.map((s) => ({ weapon: CROP_OF[s.kind] ?? 'sling', part: s.damage }));
      return [{ weapon: burn > 0 ? Crop.Chili : 'plants', part: 1 }];
    });

    let bitten = false;
    for (const { type, a } of w.events.slice(seen)) {
      if (type === Ev.HeartHurt) bitten = true;
      else if (type === Ev.Awaken) usage.awakened++;
      else if (type === Ev.Down) usage.downs++;
      else if (type === Ev.Kill && a === Nest.Nest && !w.night) usage.nests++;
    }
    let alone = false;
    for (const { p, ...before } of falls) {
      if (p.absent) continue;
      if (p.downed) usage.down += DT;
      else if (before.downed && before.revive + 1 < PLAYER.reviveTicks) alone = true;
      usage.wounds += Math.max(0, before.hp - p.hp);
    }
    if (alone) usage.alone += beastHp - w.beastHp;
    else if (bitten) usage.bites += beastHp - w.beastHp;
    // Someone may take it in its last tick.
    const taken = total(w.stock) - units;
    usage.lost += Math.max(0, dying.length - taken);
    // Harvests go through an input, so what the tick adds came from the ground.
    usage.harvested.ground += taken;
    if (w.food === 0) usage.hungry += DT;
    played.all++;
    if (w.food > BEAST.foodMax / 2) played.half++;
    usage.half = played.half / played.all;
    if (hurries) usage.haste += DT;
    if (w.leg === Leg.LastNight) {
      const there = w.enemies.filter(({ kind }) => kind !== Nest.Nest).length;
      const last = (usage.finale ??= {
        night: w.day,
        seconds: 0,
        crowd: 0,
        most: 0,
        quiet: 0,
        idle: 0,
        bites: 0,
        wounds: 0,
        downs: 0,
      });
      finale.ticks++;
      finale.crowd += there;
      if (there === 0) finale.quiet++;
      last.seconds += DT;
      last.crowd = finale.crowd / finale.ticks;
      last.most = Math.max(last.most, there);
      last.quiet = finale.quiet / finale.ticks;
      last.idle = finale.idle / Math.max(1, finale.all);
      last.bites += Math.max(0, beastHp - w.beastHp);
      for (const { p, hp } of falls) last.wounds += Math.max(0, hp - p.hp);
      last.downs += w.events.slice(seen).filter(({ type }) => type === Ev.Down).length;
    }
    usage.sap = w.sap;
    usage.crowd = Math.max(usage.crowd, w.enemies.length);
    usage.spare = CROPS.reduce((sum, crop, i) => sum + crop.food * w.stock[i], 0);
  };
  return usage;
}

const total = (stock: readonly number[]): number => stock.reduce((a, b) => a + b, 0);
