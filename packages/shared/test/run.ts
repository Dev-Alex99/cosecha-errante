import {
  Building,
  DAY_TICKS,
  Difficulty,
  GameHost,
  LAST_NIGHT,
  NIGHT_TICKS,
  Leg,
  Phase,
  ROUTE,
  RUINS,
  STRETCHES,
  TICK_RATE,
  Upgrade,
  World,
  computeStats,
  encodeSnapshot,
  type BiomeId,
  type BoonId,
  type Player,
  type PlayerInput,
  type Route,
  type Tale,
  type UpgradeId,
  sec,
} from '../src/index.ts';
import { roadsOf } from '../src/systems/stretches.ts';
import { StateHash } from '../src/hash.ts';
import { Beginners, botInput } from './bot.ts';
import { ADAPTIVE, STRATEGIES, type Strategy, type StrategyName } from './strategies.ts';
import { Team } from './team.ts';
import { seeded } from './random.ts';
import { measure, type Usage } from './usage.ts';

export interface RunResult extends Usage {
  won: boolean;
  seconds: number;
  day: number;
  beastHp: number;
  kills: number;
  /** Largest snapshot of those looked at: one in ten. */
  maxBytes: number;
  /** Fingerprint of the whole game: see StateHash. */
  hash: string;
  /** What the game itself tells of it. */
  tale: Tale;
}

const SNAPSHOT_EVERY = 2;
/** Seconds. Nobody who plays takes half of it. */
const LONGEST = 3600;

/** A whole game of one team. With `act` false they stand still. */
export function playRun(
  players: number,
  seed: number,
  name: StrategyName = 'medio',
  act = true,
  difficulty: Difficulty = Difficulty.Normal,
  route: Route = ROUTE,
  /** Levels that the granary, the lookout and the workshop already have. */
  granary = 0,
  /** The game ends when the beast sets off after that many. */
  stretches = STRETCHES,
  lookout = 0,
  workshop = 0,
): RunResult {
  // It never sends anything: nobody is listening, and it is a fourth of the time.
  const host = new GameHost(Infinity, () => seed);
  // Nor does it need the recording: the seed is enough to play it again.
  host.world = new World(seed);
  host.world.setDifficulty(difficulty);
  host.world.setRoute(route);
  const built = Object.entries({
    [Building.Granary]: granary,
    [Building.Lookout]: lookout,
    [Building.Workshop]: workshop,
  });
  const works = built.filter(([, level]) => level > 0).map(([id, level]) => [id, { level, given: [], relic: false }]);
  host.world.setVillage({ ...RUINS, works: Object.fromEntries(works) });
  for (let i = 0; i < players; i++) host.join();
  const strategy: Strategy = STRATEGIES[name];
  if (strategy.seeds) host.world.setSeeds(strategy.seeds);
  const { guests = [] }: Strategy = STRATEGIES[name];
  for (let i = 0; i < players && guests.length > 0; i++) host.world.setGuest(i, guests[i % guests.length]);
  host.command(0, { t: 'start' });
  const w = host.world;
  const usage = measure(w);
  const bots = playersOf(strategy, seed);
  const { first = null } = strategy;
  if (first === Upgrade.Trial)
    w.statsOf = (id) => {
      const p = w.players.get(id);
      return computeStats(
        (p?.upgrades ?? []).filter((one) => one !== first),
        p?.guest,
      );
    };
  const connect = connection(strategy);
  const hash = new StateHash();
  let maxBytes = 0,
    heaviest = 0;
  for (let seq = 1; w.phase === Phase.Playing && w.stretch < stretches && w.tick < TICK_RATE * LONGEST; seq++) {
    connect(host, seq);
    if (act)
      for (const p of w.players.values()) {
        if (p.absent) continue;
        host.input(p.id, bots.input(w, p, seq));
        const isFirst = first !== null && p.offer.length > 0 && p.upgrades.length === 0;
        if (isFirst) p.offer = [first];
        const upgrade = isFirst ? first : p.offer.length > 0 ? bots.upgrade(w, p) : null;
        if (upgrade !== null) host.command(p.id, { t: 'upgrade', upgrade });
        if (w.leg === Leg.Village && !p.ready && strategy.hurries) host.command(p.id, { t: 'ready', ready: true });
        const roads = p.road === null ? roadsOf(w) : [];
        if (roads.length > 0) host.command(p.id, { t: 'road', road: bots.road(w, roads) });
        if (w.choice.length > 0 && p.vote === null) host.command(p.id, { t: 'boon', boon: bots.boon(w) });
      }
    host.step();
    if (w.tick % SNAPSHOT_EVERY !== 0) continue;
    hash.addEvents(w);
    // To weigh them all would take longer than the game: only those with more in them than any before, or almost.
    const load = loadOf(w);
    if (load > heaviest * 0.97) maxBytes = Math.max(maxBytes, encodeSnapshot(w).byteLength);
    heaviest = Math.max(heaviest, load);
    // The whole state costs more than the game itself, and a difference does not go away in a second.
    if (w.tick % TICK_RATE === 0) hash.add(w);
    w.events.length = 0;
  }
  hash.addEvents(w);
  hash.add(w);
  return {
    won: w.phase === Phase.Won,
    seconds: Math.round(w.tick / TICK_RATE),
    day: w.day,
    beastHp: Math.round(w.beastHp),
    kills: [...w.players.values()].reduce((sum, p) => sum + p.kills, 0),
    ...usage,
    maxBytes,
    hash: hash.toString(),
    tale: w.tale(),
  };
}

/** Who plays: what each one presses, and which upgrade they take when there is one to take. */
interface Bots {
  input(w: World, p: Player, seq: number): PlayerInput;
  upgrade(w: World, p: Player): UpgradeId | null;
  /** What they want for the shell, out of what there is to choose. */
  boon(w: World): BoonId;
  /** Where they want to go from the village, out of where they can. */
  road(w: World, roads: readonly BiomeId[]): BiomeId;
}

function playersOf(strategy: Strategy, seed: number): Bots {
  if (!strategy.uncoordinated) return new Team({ ...ADAPTIVE, ...strategy }, seed, strategy.gunners);
  const any = seeded(seed * 17 + 3);
  const beginners = strategy.uncoordinated === 'same' ? new Beginners(seeded(seed * 23 + 5)) : null;
  return {
    input: (w, p, seq) => beginners?.input(w, p, seq) ?? botInput(w, p, seq, 22),
    // They have no plan: any of them.
    upgrade: (_, { offer }) => offer[Math.floor(any() * offer.length)],
    boon: ({ choice }) => choice[Math.floor(any() * choice.length)],
    road: (_, roads) => roads[Math.floor(any() * roads.length)],
  };
}

const AWAY_STEPS = sec(20);

/** From one second before each dawn and each nightfall until one second after. */
const isTurning = ({ day, night, clock }: World): boolean =>
  (clock < sec(1) && (night || day > 1)) || clock >= (night ? NIGHT_TICKS : DAY_TICKS) - sec(1);

/** When those of `boss` leave, before it comes, and how long after that they are back. */
export const DODGE = { before: sec(3), after: sec(20) };
const isComing = ({ leg, clock }: World): boolean =>
  (leg === Leg.Pass && clock >= DAY_TICKS - DODGE.before) ||
  (leg === Leg.LastNight && clock < DODGE.after) ||
  (leg === Leg.Return && clock < LAST_NIGHT.returns + DODGE.after);

/** Takes the players of a strategy out and back. It counts steps: with everybody out, the clock of the game stops. */
function connection({ away }: Strategy): (host: GameHost, seq: number) => void {
  let left = 0;
  return (host, seq) => {
    const { day, night, players } = host.world;
    if (!away) return;
    const ids = [...players.keys()];
    const who = away === 'all' ? ids : ids.slice(-1);
    if (away === 'nights') {
      for (const id of who) host.setAbsent(id, night);
      return;
    }
    if (away === 'boss') {
      for (const id of ids.slice(1)) host.setAbsent(id, isComing(host.world));
      return;
    }
    if (away === 'blinks') {
      for (const id of ids.slice(1)) host.setAbsent(id, isTurning(host.world));
      return;
    }
    if (away === 'end' || away === 'third') {
      const { leg, stretch } = host.world;
      if (away === 'end' ? leg === Leg.Return : stretch === STRETCHES - 1)
        for (const id of ids.slice(1)) host.setAbsent(id, true);
      return;
    }
    if (left === 0 && night && day === (away === 'all' ? 2 : 1)) {
      left = seq;
      for (const id of who) host.setAbsent(id, true);
    } else if (away === 'all' && left > 0 && seq === left + AWAY_STEPS) for (const id of who) host.setAbsent(id, false);
  };
}

/** What the lists of a snapshot take, in bits. The rest is almost always the same. */
const loadOf = ({ enemies, projectiles, pickups, events }: World): number =>
  enemies.length * 64 + projectiles.length * 54 + pickups.length * 50 + events.length * 48;
