import {
  Awakened,
  BEAST,
  BIOMES,
  BOON,
  BOONS,
  Boon,
  BARN,
  Building,
  LANTERNS,
  LANTERN_REACH,
  CROPS,
  CROP_COUNT,
  Crop,
  Deed,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  Guest,
  LAST_NIGHT,
  NIGHT_TICKS,
  Leg,
  MAX_ENEMIES,
  Nest,
  NO_OWNER,
  PLAYER,
  Phase,
  OFFERED,
  SAP,
  Shot,
  Stage,
  UPGRADES,
  WAY,
  biomeOn,
  computeStats,
  isSung,
  singersOf,
  sec,
  worksOf,
  type Enemy,
  type Player,
  type PlayerInput,
  type World,
} from '../src/index.ts';

const nameOf = (names: Record<string, number>, value: number): string =>
  Object.keys(names).find((name) => names[name] === value)!;

const AWAKENED = Object.entries(Awakened);

/**
 * What the recorded games must go through, because two versions of a rule nobody reaches look the same. When a new rule
 * has a case of its own, add it here and to `watch`.
 */
export const SITUATIONS: readonly string[] = [
  ...Object.keys(Ev).map((name) => `event ${name}`),
  ...Object.keys(EnemyKind).map((name) => `enemy ${name}`),
  ...CROPS.map((_, crop) => `crop ${crop} used`),
  ...Object.values(BIOMES).map(({ name }) => `the beast walks through ${name}`),
  'a plant that grows goes on in another biome',
  'a ripe plant goes on in another biome',
  'the beast starves',
  'the beast is well fed',
  'the beast stops being content',
  'the beast becomes content again',
  'a player gets up alone',
  'a player gets up with help',
  'a player gets up alone after the end',
  ...AWAKENED.map(([name]) => `${name} awake and nobody standing`),
  'an awakened plant nobody attends bites the heart',
  'a harvest does not fit in the store',
  'a nest is broken by day',
  'a nest opens by itself at night',
  'a stone bounces off a nest',
  ...OFFERED.map((id) => `a player takes ${UPGRADES[id].name}`),
  'two choices wait for the same player',
  ...Object.values(BOONS).map(({ name }) => `the team chooses ${name}`),
  'the team has nothing to agree on, and chance decides',
  'nobody waits any longer for what somebody wants',
  'the store has more than it could before',
  'a plant grows with compost',
  'a parasite is slow next to a lantern',
  'someone comes in halfway with choices waiting',
  'someone takes the body of who left, with an upgrade',
  'a grain goes through an enemy',
  'and hurts another',
  'a bomb that reaches further',
  'the beast arrives at the pass by day',
  'the beast arrives at the pass by night',
  'the beast gets hungry at the pass',
  'a plant wakes up at the pass',
  'the last night is lost',
  'the shell is cleared, and another assault comes',
  ...Object.keys(ENEMIES[EnemyKind.NestQueen].states).map((state) => `the Queen: ${state}`),
  'the Queen runs into somebody',
  'an awakened plant stops the Queen dead',
  'a nest of the Queen is broken in time',
  'a nest of the Queen opens',
  'the last dawn is a lie',
  'the Queen that comes back charges twice in a row',
  'the team changes while the Queen lives',
  'the Queen lives longer than a night',
  'an awakened plant next to the Queen loses life in her blow',
  ...Object.keys(ENEMIES[EnemyKind.EmberColossus].states).map((state) => `the Rescoldo: ${state}`),
  'the lava wakes a plant up',
  ...Object.keys(ENEMIES[EnemyKind.WhiteHunger].states).map((state) => `the White Hunger: ${state}`),
  'a player melts the ice of a plot',
  'the beast eats while there is ice in the store',
  'a lantern is out',
  'the light reaches an enemy',
  'the beast lies down at the village',
  'whoever is absent does not count to go on',
  'the beast goes on because everybody is ready',
  'most of them are ready, and the rest have a while',
  'someone comes in while the beast is at the village',
  'the beast goes on with someone still at the village',
  'a crop is handed over for the second level',
  'a game starts with something rebuilt',
  'the team chooses to go to another land than what was next',
  'the team does not agree on where to go',
  'the beast goes over a pass, and the light reaches an enemy while the game goes on',
  'the beast gets some of its life back when it goes over a pass',
  'the team chooses the same thing twice, and it is not the store',
  'the high difficulty',
  'as many enemies as the game allows',
  'a plant wakes up over the limit of enemies',
  'victory',
  'defeat',
  'play after the end',
  'play after a restart',
  'an input with a crop that does not exist',
  'a song holds a restless plant',
  'whoever sings is hurt',
  ...[Crop.Corn, Crop.Chili, Crop.Pumpkin].map((crop) => `someone eats ${CROPS[crop].name}`),
  'what someone ate keeps a blow from them',
  'an awakened plant goes for whoever herds it from further than for the rest',
  'someone comes in halfway and is slow to play',
  'a shot in flight of someone who left',
  'an enemy dies after the one who hit it left',
  'someone is absent while others play, and comes back',
  'someone is absent while down',
  'everybody is absent, and someone comes back',
  'someone takes the hurt body of who left',
  'someone takes the body of who left while down',
];

/**
 * The situations that a game goes through, from before its first tick. `look` goes after each tick, with its events still
 * there. It only reads what the world makes public.
 */
export function watch(w: World): { seen: ReadonlySet<string>; look: () => void } {
  const seen = new Set<string>();
  const saw = (condition: boolean, name: string): void => {
    if (condition) seen.add(name);
  };
  const begins = w.tick;
  /** Tick each player came in, until the first input. */
  const silent = new Map<Player, number>();
  const known = new Set<Player>();
  const apply = w.applyInput.bind(w);
  w.applyInput = (id: number, input: PlayerInput) => {
    saw(input.crop >= CROP_COUNT, 'an input with a crop that does not exist');
    const p = w.players.get(id);
    const store = [...w.stock];
    if (p) {
      const { useCd } = p.mover;
      apply(id, input);
      saw(p.mover.useCd > useCd && w.stock[p.crop] < store[p.crop], `crop ${p.crop} used`);
      silent.delete(p);
    }
  };

  const setAbsent = w.setAbsent.bind(w);
  w.setAbsent = (id, absent) => {
    const p = w.players.get(id);
    const playing = w.phase === Phase.Playing;
    const [before, others] = [p?.absent, [...w.players.values()].some((o) => o !== p && !o.absent)];
    setAbsent(id, absent);
    if (!p || !playing || before === absent) return;
    if (absent) saw(p.downed, 'someone is absent while down');
    else
      saw(
        true,
        others ? 'someone is absent while others play, and comes back' : 'everybody is absent, and someone comes back',
      );
  };
  const takeUpgrade = w.takeUpgrade.bind(w);
  w.takeUpgrade = (id, upgrade) => {
    const p = w.players.get(id);
    const before = p?.upgrades.length;
    takeUpgrade(id, upgrade);
    if (p && p.upgrades.length !== before) seen.add(`a player takes ${UPGRADES[upgrade].name}`);
  };
  const addPlayer = w.addPlayer.bind(w);
  w.addPlayer = (id) => {
    const p = addPlayer(id);
    saw(w.leg === Leg.Village, 'someone comes in while the beast is at the village');
    // Whoever takes no body comes in unhurt.
    saw(!p.downed && p.hp < PLAYER.hp, 'someone takes the hurt body of who left');
    saw(p.downed, 'someone takes the body of who left while down');
    saw(p.offer.length > 0 && p.upgrades.length === 0, 'someone comes in halfway with choices waiting');
    saw(p.upgrades.length > 0, 'someone takes the body of who left, with an upgrade');
    return p;
  };

  let { biome, content, leg, boons, beastHp: life } = w;
  let clock = 0;
  /** Whether somebody was at the village in the last tick. */
  let far = false;
  saw(Object.keys(w.village.works).length > 0, 'a game starts with something rebuilt');
  let votes: (number | null)[] = [];
  let assaults = 0;
  /** All the life of the Queen in the last tick, or 0. */
  let whole = 0;
  /** Whether each plot was under the ice a tick ago. */
  let ice: boolean[] = [];
  /** What a Queen did in it. */
  let doing = '';
  let enemies: Enemy[] = [];
  /** Who sang in the last tick. */
  let sang = new Set<number>(),
    guards = new Set<number>();
  let through = new Set<number>();
  let falls = new Map<Player, { downT: number; revive: number }>();
  const look = (): void => {
    const players = [...w.players.values()];
    const playing = w.phase === Phase.Playing;
    for (const { type } of w.events) seen.add(`event ${nameOf(Ev, type)}`);
    for (const { kind } of w.enemies) seen.add(`enemy ${nameOf(EnemyKind, kind)}`);

    if (playing) seen.add(`the beast walks through ${BIOMES[w.biome].name}`);
    if (playing && w.biome !== biome)
      for (const { stage, t } of w.plots) {
        // With a new stage it starts from zero.
        saw(stage === Stage.Growing && t > 2, 'a plant that grows goes on in another biome');
        saw(stage === Stage.Ripe && t > 2, 'a ripe plant goes on in another biome');
      }
    ({ biome } = w);
    if (w.boons.length > boons.length) {
      const chosen = w.boons.at(-1)!;
      seen.add(`the team chooses ${BOONS[chosen].name}`);
      saw(
        chosen !== Boon.DeepBarn && boons.includes(chosen),
        'the team chooses the same thing twice, and it is not the store',
      );
      const said = votes.filter((vote) => vote !== null);
      const times = [...new Set(said)].map((id) => said.filter((vote) => vote === id).length).toSorted((a, b) => b - a);
      saw(times.length > 1 && times[0] === times[1], 'the team has nothing to agree on, and chance decides');
      saw(w.clock >= BOON.open && votes.includes(null), 'nobody waits any longer for what somebody wants');
    }
    ({ boons } = w);
    votes = players.filter((p) => !p.absent).map(({ vote }) => vote);
    saw(w.stock.reduce((a, b) => a + b) > BARN, 'the store has more than it could before');
    saw(
      w.plots.some(({ stage, compost }) => compost && stage === Stage.Growing),
      'a plant grows with compost',
    );
    const dazzles = w.shell().dazzle > 0;
    const isLit = ({ x, y }: Enemy): boolean =>
      dazzles && LANTERNS.some((at) => Math.hypot(at.x - x, at.y - y) < LANTERN_REACH);
    saw(
      w.enemies.some((e) => w.defOf(e).family === 'parasite' && isLit(e)),
      'a parasite is slow next to a lantern',
    );
    const singers = singersOf(w);
    saw(
      singers.length > 0 && w.plots.some(({ stage }, i) => stage === Stage.Restless && isSung(singers, i)),
      'a song holds a restless plant',
    );
    saw(
      w.events.some(({ type, a }) => type === Ev.PlayerHurt && sang.has(a)),
      'whoever sings is hurt',
    );
    sang = new Set(players.filter(({ deed }) => deed === Deed.Sing).map(({ id }) => id));
    for (const p of players) {
      if (p.deed === Deed.Eat) seen.add(`someone eats ${CROPS[p.deedCrop].name}`);
      saw(guards.has(p.id) && !p.guarded, 'what someone ate keeps a blow from them');
      const { x, y } = p.mover;
      saw(
        p.guest === Guest.Goatherd &&
          !p.downed &&
          w.enemies.some(
            (e) =>
              e.state === 'walk' &&
              w.defOf(e).family === 'awakened' &&
              players.every(({ mover }) => Math.hypot(mover.x - e.x, mover.y - e.y) > 1.2 * computeStats([]).leash) &&
              Math.hypot(x - e.x, y - e.y) < w.statsOf(p.id).leash,
          ),
        'an awakened plant goes for whoever herds it from further than for the rest',
      );
    }
    guards = new Set(players.filter(({ guarded }) => guarded).map(({ id }) => id));
    saw(playing && w.food === 0, 'the beast starves');
    saw(playing && w.food > BEAST.wellFed, 'the beast is well fed');
    if (playing && w.content !== content)
      seen.add(w.content ? 'the beast becomes content again' : 'the beast stops being content');
    content = w.content;
    for (const [p, { downT, revive }] of falls) {
      if (p.downed || !w.players.has(p.id)) continue;
      const helped = revive + 1 >= PLAYER.reviveTicks;
      saw(!helped && downT + 1 >= PLAYER.selfReviveTicks, 'a player gets up alone');
      saw(helped, 'a player gets up with help');
      saw(!helped && w.phase > Phase.Playing, 'a player gets up alone after the end');
    }
    falls = new Map(players.filter((p) => p.downed).map((p) => [p, { downT: p.downT, revive: p.revive }]));

    const standing = players.some((p) => !p.downed);
    for (const [name, kind] of AWAKENED)
      saw(playing && !standing && w.enemies.some((e) => e.kind === kind), `${name} awake and nobody standing`);
    saw(
      w.enemies.some((e) => e.state === 'gnaw'),
      'an awakened plant nobody attends bites the heart',
    );
    saw(w.room() === 0 && w.events.some((e) => e.type === Ev.Harvest), 'a harvest does not fit in the store');
    const broken = w.events.some((e) => e.type === Ev.Kill && e.a === Nest.Nest);
    saw(broken, w.night ? 'a nest opens by itself at night' : 'a nest is broken by day');
    saw(
      w.events.some((e) => e.type === Ev.Hit && e.a === 0 && e.target === Nest.Nest),
      'a stone bounces off a nest',
    );
    const opened = SAP.opens.filter((amount) => w.sap >= amount).length;
    saw(
      players.some(({ upgrades }) => opened - upgrades.length > 1),
      'two choices wait for the same player',
    );
    saw(through.size > 0, 'a grain goes through an enemy');
    const flying = new Map(w.projectiles.map((s) => [s.id, s]));
    saw(
      [...through].some((id) => !flying.has(id)),
      'and hurts another',
    );
    // In its last tick it could also end in the air.
    through = new Set(w.projectiles.filter((s) => s.struck > 0 && s.life > 1).map(({ id }) => id));
    saw(
      w.events.some((e) => e.type === Ev.Boom && e.a > 0),
      'a bomb that reaches further',
    );
    saw(w.leg === Leg.Pass && leg === Leg.Road, `the beast arrives at the pass by ${w.night ? 'night' : 'day'}`);
    const went = w.leg === Leg.Descent && leg === Leg.LastNight;
    saw(w.leg === Leg.Village && leg === Leg.Descent, 'the beast lies down at the village');
    saw(w.leg === Leg.Road && leg === Leg.Village && far, 'the beast goes on with someone still at the village');
    ({ leg } = w);
    saw(
      w.turn !== null && w.turn !== biomeOn(w.route, w.seed, 1),
      'the team chooses to go to another land than what was next',
    );
    if (leg === Leg.Village) {
      const votes = players.flatMap(({ road }) => road ?? []);
      saw(new Set(votes).size > 1, 'the team does not agree on where to go');
      far = players.some(({ mover }) => mover.x > WAY.from.x + 40);
      const here = players.filter((p) => !p.absent),
        ready = here.filter((p) => p.ready).length;
      const jumps = w.clock > clock + 1;
      saw(jumps && ready === here.length, 'the beast goes on because everybody is ready');
      saw(jumps && here.length < players.length, 'whoever is absent does not count to go on');
      saw(jumps && ready < here.length, 'most of them are ready, and the rest have a while');
      const { level, given } = worksOf(w.village, Building.Granary);
      saw(level === 1 && given.length > 0, 'a crop is handed over for the second level');
    }
    ({ clock } = w);
    const atPass = playing && (leg === Leg.Pass || leg === Leg.LastNight);
    saw(atPass && w.food < BEAST.content, 'the beast gets hungry at the pass');
    const heard = (type: number): boolean => w.events.some((e) => e.type === type);
    saw(atPass && heard(Ev.Awaken), 'a plant wakes up at the pass');
    saw(leg === Leg.LastNight && w.phase === Phase.Lost, 'the last night is lost');
    if (atPass && heard(Ev.Assault)) assaults++;
    saw(assaults > LAST_NIGHT.assaults.length, 'the shell is cleared, and another assault comes');
    const queen = w.enemies.find(({ kind }) => kind === EnemyKind.NestQueen);
    if (queen && playing) {
      seen.add(`the Queen: ${queen.state}`);
      saw(whole > 0 && queen.maxHp !== whole, 'the team changes while the Queen lives');
      saw(w.clock === NIGHT_TICKS, 'the Queen lives longer than a night');
      const slams = w.events.some((e) => e.type === Ev.Slam && e.a === 1);
      const plants = w.events.some((e) => e.type === Ev.Hit && AWAKENED.some(([, kind]) => kind === e.target));
      saw(slams && plants, 'an awakened plant next to the Queen loses life in her blow');
    }
    whole = queen?.maxHp ?? 0;
    const either = queen ?? w.enemies.find(({ kind }) => kind === EnemyKind.LastQueen);
    if (either && playing) {
      saw(either.state === 'skid', 'the Queen runs into somebody');
      const plants = w.events.some((e) => e.type === Ev.Hit && AWAKENED.some(([, kind]) => kind === e.target));
      saw(either.state === 'stuck' && either.age === 0 && plants, 'an awakened plant stops the Queen dead');
      const chained = either.kind === EnemyKind.LastQueen && doing === 'charge' && either.state === 'aim';
      saw(chained, 'the Queen that comes back charges twice in a row');
    }
    doing = either?.state ?? '';
    const broke = w.events.some((e) => e.type === Ev.Kill && e.a === Nest.Brood);
    saw(broke, 'a nest of the Queen is broken in time');
    saw(
      w.enemies.some(({ kind, state }) => kind === Nest.Brood && state === 'open'),
      'a nest of the Queen opens',
    );
    saw(leg === Leg.Return, 'the last dawn is a lie');
    const ember = w.enemies.find(({ kind }) => kind === EnemyKind.EmberColossus);
    if (ember && playing) seen.add(`the Rescoldo: ${ember.state}`);
    saw(heard(Ev.Awaken) && w.projectiles.some(({ kind }) => kind === Shot.Lava), 'the lava wakes a plant up');
    const hunger = w.enemies.find(({ kind }) => kind === EnemyKind.WhiteHunger);
    if (hunger && playing) seen.add(`the White Hunger: ${hunger.state}`);
    const frozen = w.plots.map((plot) => plot.frozen);
    saw(playing && heard(Ev.Water) && ice.some((was, i) => was && !frozen[i]), 'a player melts the ice of a plot');
    ice = frozen;
    saw(heard(Ev.Feed) && w.iced.some((units) => units > 0), 'the beast eats while there is ice in the store');
    saw(w.dimmed.length > 0, 'a lantern is out');
    saw(w.phase === Phase.Won && heard(Ev.Kill), 'the light reaches an enemy');
    const { from, lasts } = LAST_NIGHT.sunrise;
    const dawns = leg === Leg.Descent && w.clock > from && w.clock <= from + lasts;
    saw(
      playing && dawns && w.events.some((e) => e.type === Ev.Kill && enemies.some(({ hp }) => hp > 0)),
      'the beast goes over a pass, and the light reaches an enemy while the game goes on',
    );
    saw(went && w.beastHp > life, 'the beast gets some of its life back when it goes over a pass');
    life = w.beastHp;
    saw(playing && w.difficulty === Difficulty.Hard, 'the high difficulty');
    saw(w.enemies.length >= MAX_ENEMIES, 'as many enemies as the game allows');
    saw(w.enemies.length > MAX_ENEMIES, 'a plant wakes up over the limit of enemies');

    saw(w.phase === Phase.Won, 'victory');
    saw(w.phase === Phase.Lost, 'defeat');
    saw(w.phase > Phase.Playing && players.some((p) => p.moving), 'play after the end');
    saw(playing && begins > 0, 'play after a restart');

    for (const p of players) {
      if (!known.has(p) && playing) silent.set(p, w.tick);
      known.add(p);
      saw(w.tick - (silent.get(p) ?? w.tick) >= sec(1), 'someone comes in halfway and is slow to play');
    }
    const gone = (id: number): boolean => id !== NO_OWNER && !w.players.has(id);
    saw(
      w.projectiles.some((s) => gone(s.owner)),
      'a shot in flight of someone who left',
    );
    saw(
      enemies.some((e) => e.hp === 0 && gone(e.lastHitBy)),
      'an enemy dies after the one who hit it left',
    );
    enemies = w.enemies;
  };
  return { seen, look };
}
