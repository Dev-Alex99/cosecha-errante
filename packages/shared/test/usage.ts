import {
  BEAST,
  BIOMES,
  Btn,
  Building,
  CROPS,
  Crop,
  DT,
  Deed,
  ENEMIES,
  EnemyKind,
  Ev,
  Leg,
  MOUTH,
  isLastNight,
  Nest,
  OFFERED,
  PEBBLE,
  TEARS,
  PLAYER,
  Phase,
  Shot,
  Stage,
  type Enemy,
  type Player,
  type PlayerInput,
  type Projectile,
  type UpgradeId,
  type World,
  sec,
  worksOf,
} from '../src/index.ts';
import { hypot } from '../src/hypot.ts';
import { Copies, finder } from './copies.ts';
import { noteStretch, type StretchUsage } from './stretch-usage.ts';
import { watchEmber, type EmberFight } from './ember-usage.ts';
import { watchHunger, type HungerFight } from './hunger-usage.ts';
import { watchReturn, type Return } from './return-usage.ts';
import { watchOnion, type OnionUsage } from './onion-usage.ts';
import { watchSpoils, type SpoilsUsage } from './spoils-usage.ts';
import { huntOf, watchQueens, type Hunt } from './queen-usage.ts';

/** What a team used in a game, and what it cost. Life, food and units, never actions, so that every number shows. */
export interface Usage {
  /** Life each weapon took from the enemies. `plants` is what the awakened ones trample. */
  damage: { sling: number; crops: number[]; plants: number };
  /** Units that entered the store by when the plant was harvested, and picked up from the ground. */
  harvested: { ripe: number; restless: number; ground: number };
  /** Plants pulled out, by when, and units that the beast ate. */
  plants: { ripe: number; restless: number };
  meals: number;
  /** By night: units that were shot and that the beast ate, and seconds that somebody standing was at its mouth, all together. */
  dark: { shot: number; fed: number; atMouth: number };
  /** Part of the time, from 0 to 1, that whoever is there sings. */
  sung: number;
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
  /** All the life that it lost, also to hunger. */
  suffered: number;
  /** Plants that woke up. */
  awakened: number;
  /** Most enemies at once. */
  crowd: number;
  /** Nests broken before the night. */
  nests: number;
  /** Sap collected, and upgrades taken by each player on average. */
  sap: number;
  upgrades: number;
  /** Levels of the granary at the end. */
  granary: number;
  /** Of each upgrade, the part of the players who took it. */
  took: Readonly<Partial<Record<UpgradeId, number>>>;
  /**
   * Part of the time by day, from 0 to 1, that the players who are standing have been `STILL`: neither walking nor
   * pressing anything. And the part that they do something with someone else who also does, at less than `NEAR`.
   */
  idle: number;
  /** The same as `idle`, by night. */
  idleAtNight: number;
  /** And in the day of the village, which also counts as a day. */
  idleAtStop: number;
  together: number;
  /** Days spent in each biome, also the one that was not over. */
  days: number[];
  /** Those that started, in order. */
  stretches: StretchUsage[];
  /** What the last nights were like, all together. Null if none fell. */
  finale: Finale | null;
  /** The Queen of the forest and the one that ends the journey. Null if she did not come. */
  hunt: Hunt | null;
  last: Hunt | null;
  back: Return | null;
  /** Null if it did not come. */
  ember: EmberFight | null;
  hunger: HungerFight | null;
  onion: OnionUsage;
  /** Null if no boss left anything. */
  spoils: SpoilsUsage | null;
}

export interface Finale {
  /** Seconds they lasted. */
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

type Seen = Pick<Enemy, 'id' | 'kind' | 'x' | 'y' | 'hp' | 'maxHp' | 'burn' | 'crying'>;
type Flying = Pick<Projectile, 'id' | 'kind' | 'owner' | 'x' | 'y' | 'vx' | 'vy' | 'damage' | 'struck'>;
type Standing = Pick<Player, 'hp' | 'downed' | 'revive'> & { p: Player };

/** The crop each shot comes from. The flame leaves no shot. */
const CROP_OF: Readonly<Record<number, number>> = {
  [Shot.Kernel]: Crop.Corn,
  [Shot.HardKernel]: Crop.Corn,
  [Shot.RowKernel]: Crop.Corn,
  [Shot.Bomb]: Crop.Pumpkin,
  [Shot.Onion]: Crop.Onion,
  [Shot.Wick]: Crop.Pumpkin,
};

/**
 * Measures a game from what the world makes public, before and after each input and each tick, so that it does not
 * depend on how the simulation is built inside.
 */
export function measure(w: World): Usage {
  const onion = watchOnion(w);
  const usage: Usage = {
    damage: { sling: 0, crops: CROPS.map(() => 0), plants: 0 },
    harvested: { ripe: 0, restless: 0, ground: 0 },
    plants: { ripe: 0, restless: 0 },
    meals: 0,
    dark: { shot: 0, fed: 0, atMouth: 0 },
    sung: 0,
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
    suffered: 0,
    bites: 0,
    awakened: 0,
    crowd: 0,
    nests: 0,
    sap: 0,
    upgrades: 0,
    granary: 0,
    took: {},
    idle: 0,
    idleAtNight: 0,
    idleAtStop: 0,
    together: 0,
    days: Object.values(BIOMES).map(() => 0),
    stretches: [],
    finale: null,
    hunt: null,
    last: null,
    back: null,
    ember: null,
    hunger: null,
    onion: onion.usage,
    spoils: null,
  };
  /** Ticks of all the players, by day and by night, and the last one at which each did something. */
  const day = { all: 0, idle: 0, together: 0 };
  const night = { all: 0, idle: 0 };
  const stop = { all: 0, idle: 0 };
  const played = { all: 0, half: 0, there: 0, sung: 0 };
  const active = new Map<number, number>();

  /** The enemies, the last time their life was counted. */
  const known = new Copies<Seen>(
    ({ id, kind, x, y, hp, maxHp, burn, crying }) => ({ id, kind, x, y, hp, maxHp, burn, crying }),
    (to, { id, kind, x, y, hp, maxHp, burn, crying }) => {
      to.id = id;
      to.kind = kind;
      to.x = x;
      to.y = y;
      to.hp = hp;
      to.maxHp = maxHp;
      to.burn = burn;
      to.crying = crying;
    },
  );
  /** Credits what each enemy lost since then. One that is no longer there lost all it had. */
  const credit = (sharesOf: (enemy: Seen) => Share[]): void => {
    const now = finder(w.enemies);
    for (let i = 0; i < known.length; i++) {
      const enemy = known.at(i);
      const lost = Math.max(0, enemy.hp) - Math.max(0, now(enemy.id)?.hp ?? 0);
      if (lost <= 0) continue;
      const shares = sharesOf(enemy);
      const whole = total(shares.map(({ part }) => part));
      for (const { weapon, part } of shares) {
        if (typeof weapon === 'number') usage.damage.crops[weapon] += (lost * part) / whole;
        else usage.damage[weapon] += (lost * part) / whole;
        const hunt = huntOf(usage, enemy.kind);
        const fate = weapon === Crop.Onion ? 'tears' : weapon;
        if (hunt && typeof fate === 'string') hunt[fate] += (lost * part) / whole / enemy.maxHp;
        if (enemy.kind === EnemyKind.EmberColossus && usage.ember && weapon === 'plants')
          usage.ember.plants += (lost * part) / whole / enemy.maxHp;
        if (enemy.kind === EnemyKind.WhiteHunger && usage.hunger && weapon === 'plants')
          usage.hunger.plants += (lost * part) / whole / enemy.maxHp;
      }
    }
    known.length = 0;
    for (const enemy of w.enemies) if (!isNest(enemy.kind)) known.add(enemy);
  };

  const apply = w.applyInput.bind(w);
  w.applyInput = (id: number, input: PlayerInput) => {
    const p = w.players.get(id);
    if (input.mx !== 0 || input.my !== 0 || input.buttons !== 0) active.set(id, w.tick);
    const useCd = p?.mover.useCd ?? 0,
      units = total(w.stock),
      { food, beastHp } = w,
      stages = input.buttons & Btn.Interact ? w.plots.map(({ stage }) => stage) : NONE;
    const { village } = w,
      seen = w.events.length;
    apply(id, input);
    // A relic is not a unit.
    if (w.village !== village && w.village.relics === village.relics) usage.stretches[w.stretch].given++;
    const shot = p !== undefined && p.mover.useCd > useCd;
    // Whatever is hurt before the next tick, the crop did it.
    if (shot) {
      usage.shot[p.crop]++;
      if (w.night) usage.dark.shot++;
      credit(() => [{ weapon: p.crop, part: 1 }]);
    }
    // Not by what leaves the store: what it eats also warms it, and what was under the ice comes back.
    for (let i = seen; i < w.events.length; i++) {
      if (w.events[i].type !== Ev.Feed && w.events[i].type !== Ev.Toss) continue;
      usage.meals++;
      if (w.night) usage.dark.fed++;
    }
    if (w.food > food) usage.fed[p!.crop] += w.food - food;
    usage.healed += w.beastHp - beastHp;
    if (stages.length === 0) return;
    const plot = stages.findIndex((stage, i) => stage >= Stage.Ripe && w.plots[i].stage === Stage.Empty);
    if (plot < 0) return;
    const when = stages[plot] === Stage.Restless ? 'restless' : 'ripe';
    usage.plants[when]++;
    usage.harvested[when] += total(w.stock) - units + Number(shot);
  };

  let today = 0;
  const finale = { ticks: 0, crowd: 0, quiet: 0, all: 0, idle: 0 };
  /** Those who are standing and doing something. */
  const busy: Player['mover'][] = [];
  const isBeside = (a: Player['mover']): boolean => busy.some((b) => a !== b && hypot(a.x - b.x, a.y - b.y) < NEAR);
  const spend = (): void => {
    let here = 0;
    busy.length = 0;
    for (const p of w.players.values()) {
      if (p.absent || p.downed) continue;
      here++;
      if (p.deed === Deed.Sing) played.sung++;
      if (w.night && hypot(p.mover.x - MOUTH.x, p.mover.y - MOUTH.y) < MOUTH.r) usage.dark.atMouth += DT;
      if (w.tick - (active.get(p.id) ?? 0) < STILL) busy.push(p.mover);
    }
    played.there += here;
    usage.sung = played.sung / Math.max(1, played.there);
    const idle = here - busy.length;
    if (w.night) {
      night.all += here;
      night.idle += idle;
      if (isLastNight(w.leg)) {
        finale.all += here;
        finale.idle += idle;
      }
      usage.idleAtNight = night.idle / Math.max(1, night.all);
      return;
    }
    day.all += here;
    day.idle += idle;
    if (w.leg === Leg.Descent || w.leg === Leg.Village) {
      stop.all += here;
      stop.idle += idle;
      usage.idleAtStop = stop.idle / Math.max(1, stop.all);
    }
    if (busy.length > 1) for (const mover of busy) if (isBeside(mover)) day.together++;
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

  /** The shots of the players and the players themselves, before the tick. */
  const shots = new Copies<Flying>(
    ({ id, kind, owner, x, y, vx, vy, damage, struck }) => ({ id, kind, owner, x, y, vx, vy, damage, struck }),
    (to, { id, kind, owner, x, y, vx, vy, damage, struck }) => {
      to.id = id;
      to.kind = kind;
      to.owner = owner;
      to.x = x;
      to.y = y;
      to.vx = vx;
      to.vy = vy;
      to.damage = damage;
      to.struck = struck;
    },
  );
  const team = new Copies<Standing, Player>(
    (p) => ({ p, hp: p.hp, downed: p.downed, revive: p.revive }),
    (to, p) => {
      to.p = p;
      to.hp = p.hp;
      to.downed = p.downed;
      to.revive = p.revive;
    },
  );
  /** Where those that hurt somebody in the tick did it. */
  const landed: Flying[] = [];
  const sharesOf = ({ x, y, kind, burn, crying }: Seen): Share[] => {
    const hits = landed.filter((s) => {
      // A little more than the reach of a stone.
      const { bombRadius } = w.statsOf(s.owner);
      const reach =
        CROP_OF[s.kind] === Crop.Pumpkin ? bombRadius : s.kind === Shot.Onion ? TEARS.rx : PEBBLE.radius + 5;
      return hypot(s.x - x, s.y - y) < ENEMIES[kind].radius + reach;
    });
    // Several often land in the same tick: each one gets a part according to its strength.
    if (hits.some((s) => s.damage > 0))
      return hits.map((s) => ({ weapon: CROP_OF[s.kind] ?? 'sling', part: s.damage }));
    return [{ weapon: burn > 0 ? Crop.Chili : crying > 0 ? Crop.Onion : 'plants', part: 1 }];
  };

  const hunting = watchQueens(w, usage);
  const fights = [watchEmber(w, usage), watchHunger(w, usage), watchReturn(w, usage)];
  const spoils = watchSpoils(w, usage);
  const step = w.step.bind(w);
  w.step = () => {
    const playing = w.phase === Phase.Playing;
    const seen = w.events.length,
      units = total(w.stock);
    shots.length = 0;
    for (const s of w.projectiles) if (w.players.has(s.owner)) shots.add(s);
    const { beastHp } = w;
    const hurries = w.haste > 0 && w.walkSpeed() > 0;
    let dying = 0;
    for (const { lives } of w.pickups) for (const life of lives) if (life <= 1) dying++;
    spend();
    team.length = 0;
    for (const p of w.players.values()) team.add(p);
    const look = spoils();
    step();
    if (!playing) return;
    look();
    if (w.day !== today) usage.days[w.biome]++;
    today = w.day;
    noteStretch(w, usage.stretches);

    landed.length = 0;
    const flying = finder(w.projectiles);
    for (let i = 0; i < shots.length; i++) {
      const s = shots.at(i);
      // Also those that go on after hurting somebody.
      if (flying(s.id)?.struck !== s.struck) landed.push({ ...s, x: s.x + s.vx * DT, y: s.y + s.vy * DT });
    }
    credit(sharesOf);

    hunting(seen);
    for (const watch of fights) watch();
    onion.look();
    let bitten = false;
    let downs = 0;
    for (let i = seen; i < w.events.length; i++) {
      const { type, a } = w.events[i];
      if (type === Ev.HeartHurt) bitten = true;
      else if (type === Ev.Awaken) usage.awakened++;
      else if (type === Ev.Down) downs++;
      else if (type === Ev.Kill && a === Nest.Nest && !w.night) usage.nests++;
    }
    usage.downs += downs;
    let alone = false,
      wounds = 0;
    for (let i = 0; i < team.length; i++) {
      const before = team.at(i),
        { p } = before;
      wounds += Math.max(0, before.hp - p.hp);
      if (p.absent) continue;
      if (p.downed) usage.down += DT;
      else if (before.downed && before.revive + 1 < PLAYER.reviveTicks) alone = true;
      usage.wounds += Math.max(0, before.hp - p.hp);
    }
    usage.suffered += Math.max(0, beastHp - w.beastHp);
    if (alone) usage.alone += beastHp - w.beastHp;
    else if (bitten) usage.bites += beastHp - w.beastHp;
    // Someone may take it in its last tick.
    const taken = total(w.stock) - units;
    usage.lost += Math.max(0, dying - taken);
    // Harvests go through an input, so what the tick adds came from the ground.
    usage.harvested.ground += taken;
    if (w.food === 0) usage.hungry += DT;
    played.all++;
    if (w.food > BEAST.foodMax / 2) played.half++;
    usage.half = played.half / played.all;
    if (hurries) usage.haste += DT;
    if (isLastNight(w.leg)) {
      let there = 0;
      for (const { kind } of w.enemies) if (!isNest(kind)) there++;
      const last = (usage.finale ??= {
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
      last.wounds += wounds;
      last.downs += downs;
    }
    usage.sap = w.sap;
    usage.granary = worksOf(w.village, Building.Granary).level;
    usage.crowd = Math.max(usage.crowd, w.enemies.length);
    usage.spare = 0;
    for (let i = 0; i < CROPS.length; i++) usage.spare += CROPS[i].food * w.stock[i];
  };
  return usage;
}

const isNest = (kind: EnemyKind): boolean => ENEMIES[kind].family === 'nest';
const NONE: readonly number[] = [];

function total(stock: readonly number[]): number {
  let sum = 0;
  for (const units of stock) sum += units;
  return sum;
}
