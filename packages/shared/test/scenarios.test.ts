import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  Building,
  RUINS,
  STOP,
  BEAST,
  ARENA_RY,
  Biome,
  Btn,
  CROPS,
  Crop,
  DAY_TICKS,
  Deed,
  ENEMIES,
  EnemyKind,
  Ev,
  MAX_ENEMIES,
  MAX_PLAYERS,
  MOUTH,
  PLAYER,
  PLOTS,
  PLOTS_OPEN,
  Leg,
  Phase,
  SAP,
  Stage,
  TICK_RATE,
  UPGRADES,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type Enemy,
  type World,
  USUAL_SEEDS,
  storeOf,
} from '../src/index.ts';
import { SCENARIOS, buildWorld, type ScenarioName } from '../src/scenarios.ts';
import { botInput } from './bot.ts';

/** Of all the enemies, those that come at night. */
const COMERS = Object.values(EnemyKind).filter((kind) => ENEMIES[kind].family !== 'nest');
const names = Object.keys(SCENARIOS) as ScenarioName[];

/** The bytes of every snapshot while bots play: equal bytes mean the same game. */
function play(w: World, seconds: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let seq = 1; seq <= seconds * TICK_RATE; seq++) {
    for (const p of w.players.values()) w.applyInput(p.id, botInput(w, p, seq, 22));
    w.step();
    out.push(new Uint8Array(encodeSnapshot(w)));
    w.events.length = 0;
  }
  return out;
}

describe('escenarios', () => {
  it.each(names)('%s da siempre la misma partida', (name) => {
    expect(play(buildWorld(SCENARIOS[name]), 10)).toEqual(play(buildWorld(SCENARIOS[name]), 10));
  });

  it('humo es una partida nueva sin empezar', () => {
    const w = buildWorld(SCENARIOS.humo);
    expect(w).toMatchObject({ phase: Phase.Lobby, day: 1, tick: 0 });
    w.start();
    expect(w.phase).toBe(Phase.Playing);
  });

  /** Seconds after which each plant gets restless and wakes up, by its plot. */
  function warnings(name: ScenarioName, seconds: number): Record<number, (number | undefined)[]> {
    const w = buildWorld(SCENARIOS[name]);
    const at: Record<number, (number | undefined)[]> = {};
    for (let tick = 0; tick <= seconds * TICK_RATE; tick++) {
      w.plots.forEach(({ stage }, i) => {
        if (stage === Stage.Restless) (at[i] ??= [])[0] ??= tick / TICK_RATE;
        else if (at[i]) at[i][1] ??= tick / TICK_RATE;
      });
      w.step();
    }
    return at;
  }

  it('en aviso se inquieta una planta de cada cultivo, cuando la anterior ya ha despertado', () => {
    expect(warnings('aviso', 24)).toEqual({ 7: [0.5, 6.5], 10: [8.5, 14.5], 1: [16.5, 22.5] });
    const w = buildWorld(SCENARIOS.aviso);
    expect(new Set([7, 10, 1].map((i) => w.plots[i].crop))).toEqual(new Set(USUAL_SEEDS));
    expect(w.enemies).toEqual([]);
    const late = buildWorld(SCENARIOS['aviso-noche']);
    for (let i = 0; i < TICK_RATE; i++) late.step();
    expect([late.night, late.plots[7].stage]).toEqual([true, Stage.Restless]);
  });

  it('en avisos hay varias inquietas a la vez, y las de quien tiene paciencia son las últimas', () => {
    // Who looks at it is far from all of them.
    expect(buildWorld(SCENARIOS.avisos).players.get(0)!.mover.x).toBeGreaterThan(200);
    const at = warnings('avisos', 9);
    expect(Object.fromEntries(Object.entries(at).map(([i, [, wakes]]) => [i, Math.round(wakes! * 2) / 2]))).toEqual({
      19: 3,
      6: 4.5,
      1: 6,
      7: 7,
      10: 8.5,
    });
  });

  it('granja enseña cada cultivo en cada etapa', () => {
    const w = buildWorld(SCENARIOS.granja);
    for (const stage of [Stage.Dry, Stage.Growing, Stage.Ripe, Stage.Restless])
      expect(new Set(w.plots.filter((p) => p.stage === stage).map((p) => p.crop))).toEqual(new Set(USUAL_SEEDS));
    expect(w.plots.every((p) => Object.values<number>(Stage).includes(p.stage))).toBe(true);
  });

  it('en granja una planta inquieta rinde el doble, y si nadie llega despierta', () => {
    const w = buildWorld(SCENARIOS.granja);
    const restless = w.plots.findIndex((p) => p.stage === Stage.Restless && p.crop === Crop.Corn);
    const m = w.players.get(0)!.mover;
    m.x = PLOTS[restless].x;
    m.y = PLOTS[restless].y;
    w.stock.fill(0);
    const before = w.stock[Crop.Corn];
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: Crop.Corn });
    expect(w.stock[Crop.Corn]).toBe(before + CROPS[Crop.Corn].yield * 2);

    for (let i = 0; i < CROPS[Crop.Pumpkin].restless; i++) w.step();
    const sorted = (kinds: number[]): number[] => kinds.toSorted((a, b) => a - b);
    const others = USUAL_SEEDS.filter((crop) => crop !== Crop.Corn).map((crop) => CROPS[crop].awakened);
    expect(sorted(w.enemies.map((e) => e.kind).filter((kind) => ENEMIES[kind].family === 'awakened'))).toEqual(
      sorted(others),
    );
  });

  it('en boca, cada cultivo se nota en la bestia, y luego se hace de noche', () => {
    const w = buildWorld(SCENARIOS.boca);
    const { food, beastHp } = w;
    // Nobody bothers whoever comes to see it, and there is enough to give it more than one of each.
    expect(w.enemies).toEqual([]);
    expect(Math.min(...w.seeds.map((crop) => w.stock[crop]))).toBeGreaterThan(1);
    for (const crop of Object.values(Crop)) {
      w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });
      for (let i = 0; i < PLAYER.interactCooldown; i++) w.step();
    }
    expect(w.food).toBeGreaterThan(food + CROPS[Crop.Pumpkin].food);
    expect([w.haste > 0, w.beastHp > beastHp, w.night]).toEqual([true, true, false]);
    for (let i = 0; i < 12 * TICK_RATE; i++) w.step();
    expect(w.night).toBe(true);
  });

  it('en boca-4, otro acaba de dar de comer, y quien juega está a un paso de la boca, con todo por cosechar', () => {
    const w = buildWorld(SCENARIOS['boca-4']);
    const [me, other] = [...w.players.values()].map(({ mover }) => Math.hypot(mover.x - MOUTH.x, mover.y - MOUTH.y));
    expect(other).toBeLessThan(MOUTH.r);
    expect(me).toBeGreaterThan(MOUTH.r);
    expect(me - MOUTH.r).toBeLessThan(PLAYER.speed);
    expect(w).toMatchObject({ enemies: [], clock: sec(20), night: false, food: 40 });
    expect(w.plots).toHaveLength(PLOTS_OPEN[3]);
    expect(Math.min(...w.seeds.map((crop) => w.stock[crop]))).toBeGreaterThan(1);
    expect(w.players.get(1)!.deed).toBe(Deed.Feed);
    expect(w.plots.every(({ stage }) => stage >= Stage.Ripe)).toBe(true);
  });

  it('en boca, la bestia no llega antes de la noche a su paso, y dándole el chile, sí', () => {
    const arrives = (chilies: number): boolean => {
      const w = buildWorld(SCENARIOS.boca);
      for (let i = 0; i < chilies; i++) {
        w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: Crop.Chili });
        for (let j = 0; j < PLAYER.interactCooldown; j++) w.step();
      }
      while (!w.night) w.step();
      return w.leg === Leg.LastNight;
    };
    expect([0, 3].map(arrives)).toEqual([false, true]);
  });

  it('en llegada, la bestia llega al paso de día y le queda un rato', () => {
    const w = buildWorld(SCENARIOS.llegada);
    let ticks = 0;
    for (; w.leg === Leg.Road; ticks++) w.step();
    expect(ticks).toBeGreaterThan(5 * TICK_RATE);
    expect(ticks).toBeLessThan(9 * TICK_RATE);
    expect(w.night).toBe(false);
  });

  it.each(['ultima-noche', 'ultima-noche-4'] as const)(
    'en %s cae la última, y pronto llega el primer asalto',
    (name) => {
      const w = buildWorld(SCENARIOS[name]);
      expect([w.leg, w.night]).toEqual([Leg.Pass, false]);
      for (let i = 0; i < 3 * TICK_RATE; i++) w.step();
      // Of the plants that were restless, some may already be awake.
      const parasites = (): number => w.enemies.filter((e) => w.defOf(e).family === 'parasite').length;
      expect([w.leg, w.night, parasites()]).toEqual([Leg.LastNight, true, 0]);
      for (let i = 0; i < 6 * TICK_RATE; i++) w.step();
      expect(parasites()).toBeGreaterThan(0);
    },
  );

  it.each(['etapa', 'etapa-4'] as const)(
    'en %s se abre el paso con enemigos, y la bestia baja al pueblo y se tumba',
    (name) => {
      const w = buildWorld(SCENARIOS[name]);
      expect(w.plots.filter(({ stage }) => stage !== Stage.Empty).length).toBeGreaterThan(3);
      for (let i = 0; i <= TICK_RATE; i++) w.step();
      expect(w).toMatchObject({
        phase: Phase.Playing,
        stretch: 0,
        day: 3,
        leg: Leg.Descent,
        beastHp: expect.closeTo((BEAST.hp / 2) * (1 + BEAST.rests)) as number,
      });
      const parasites = (): number => w.enemies.filter((e) => w.defOf(e).family === 'parasite').length;
      expect(parasites()).toBeGreaterThan(5);
      for (let i = 0; i < 3 * TICK_RATE; i++) w.step();
      expect(parasites()).toBe(0);
      while (w.clock < STOP.arrives) w.step();
      expect(w.leg).toBe(Leg.Village);
    },
  );

  it('en ultimo-amanecer se gana enseguida, con enemigos a los que llega la luz', () => {
    const w = buildWorld(SCENARIOS['ultimo-amanecer']);
    for (let i = 0; i <= TICK_RATE; i++) w.step();
    expect(w.phase).toBe(Phase.Won);
    expect(w.enemies.length).toBeGreaterThan(8);
    for (let i = 0; i < 3 * TICK_RATE; i++) w.step();
    expect(w.enemies).toEqual([]);
  });

  it('en mejoras-noche todos tienen algo que elegir, en plena pelea y con enemigos detrás de las cartas', () => {
    const w = buildWorld(SCENARIOS['mejoras-noche']);
    expect(Array.from(w.players.values(), ({ offer }) => offer.length)).toEqual([3, 3, 3, 3]);
    expect([w.night, w.enemies.length]).toEqual([true, MAX_ENEMIES]);
    const { y } = w.players.get(0)!.mover;
    expect(y).toBeGreaterThan(ARENA_RY * 0.7);
  });

  /** What the Queen does in a scenario while whoever plays does that, one after another. */
  function queenIn(name: ScenarioName, seconds: number, each: (w: World, queen: Enemy) => void = () => {}): string[] {
    const w = buildWorld(SCENARIOS[name]),
      queen = w.enemies.find(({ kind }) => kind === EnemyKind.NestQueen)!;
    const done: string[] = [];
    for (let i = 0; i < seconds * TICK_RATE; i++) {
      each(w, queen);
      if (done.at(-1) !== queen.state) done.push(queen.state);
      w.step();
    }
    return done;
  }

  it('en reina se come lo maduro, golpea a quien tiene cerca y acaba en el corazón, y con tres cultivos se ven los demás', () => {
    const alone = queenIn('reina', 30);
    expect(alone.slice(0, 6)).toEqual(['walk', 'eat', 'swallow', 'walk', 'eat', 'swallow']);
    expect(alone.slice(6)).toEqual(expect.arrayContaining(['raise', 'slam', 'gape', 'bite']));
    let blows = 0;
    const hurt = queenIn('reina', 12, (w, queen) => {
      if (queen.state === 'eat' && queen.age === 20) w.hurtEnemy(queen, blows++ ? 60 : 12, 1, 0, 0, 0);
    });
    // Those that she has with her gown. The others, and how she makes it anew, have scenarios of their own.
    const all = Object.keys(ENEMIES[EnemyKind.NestQueen].states);
    const dressed = all.slice(0, all.indexOf('shed')).filter((state) => state !== 'mend' && state !== 'torn');
    expect(new Set([...alone, ...hurt])).toEqual(new Set(dressed));
  });

  it('en reina-vuelve una piedra la esconde, y en reina-furiosa muerde el triple', () => {
    const back = buildWorld(SCENARIOS['reina-vuelve']);
    back.hurtEnemy(back.enemies[0], 5, 1, 0, 0, 0);
    expect(back.enemies[0].state).toBe('dive');
    const angry = buildWorld(SCENARIOS['reina-furiosa']);
    for (let i = 0; i < 3 * TICK_RATE && angry.beastHp === BEAST.hp; i++) angry.step();
    expect(BEAST.hp - angry.beastHp).toBeCloseTo(30, -1);
  });

  it('en reina-cae, una piedra abre el paso', () => {
    const w = buildWorld(SCENARIOS['reina-cae']);
    const { x, y } = w.enemies[0];
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: x, ay: y, buttons: Btn.Fire, crop: 0 });
    for (let i = 0; i < TICK_RATE; i++) w.step();
    expect([w.leg, w.enemies.some(({ kind }) => kind === EnemyKind.NestQueen)]).toEqual([Leg.Descent, false]);
  });

  it('en savia, una piedra basta para que haya una mejora que elegir', () => {
    const w = buildWorld(SCENARIOS.savia),
      me = w.players.get(0)!;
    expect(me.offer).toEqual([]);
    // Whatever they choose, there is something to try it with, and a nest to try it on.
    expect(Math.min(...w.seeds.map((crop) => w.stock[crop]))).toBeGreaterThan(0);
    expect(w.enemies.map((e) => e.kind)).toContain(EnemyKind.Nest);
    const { x, y } = w.enemies[0];
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: x, ay: y, buttons: Btn.Fire, crop: 0 });
    for (let i = 0; i < TICK_RATE; i++) w.step();
    expect(me.offer).toHaveLength(SAP.choices);
  });

  it('en mejoras-granja hay plantas pacientes y de las otras en cada edad, y al lado una que regar y otra que arrancar', () => {
    const w = buildWorld(SCENARIOS['mejoras-granja']),
      me = w.players.get(0)!;
    expect(me.upgrades.map((id) => UPGRADES[id].family)).toEqual(['farm', 'farm', 'farm']);
    expect(w.plots.filter(({ stage }) => stage === Stage.Empty)).toEqual([]);
    expect([w.enemies, w.food, w.clock, w.stock]).toEqual([[], 40, DAY_TICKS - 10 * TICK_RATE, storeOf(2, 1, 1)]);
    const { grow, ripe } = CROPS[Crop.Chili];
    expect([5, 7, 2].map((i) => w.plots[i].t)).toEqual([0, Math.round(grow * 0.6), Math.round(ripe * 0.2)]);
    for (const stage of [Stage.Growing, Stage.Ripe, Stage.Restless]) {
      const kinds = w.plots.filter((plot) => plot.stage === stage).map(({ patience }) => patience > 1);
      expect(new Set(kinds)).toEqual(new Set([true, false]));
    }
    const press = (): void => {
      me.interactCd = 0;
      w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: 0 });
    };
    press();
    expect(w.plots[4]).toMatchObject({ stage: Stage.Growing, patience: w.statsOf(0).patience });
    me.mover.x += 24;
    press();
    expect(w.events.map(({ type }) => type)).toContain(Ev.Bounty);
  });

  it('en grano-duro, una ráfaga hiere a los de delante y a alguno de los de detrás', () => {
    const w = buildWorld(SCENARIOS['grano-duro']);
    const foes = [...w.enemies],
      whole = foes.map(({ hp }) => hp);
    const { x, y } = foes[1];
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: x, ay: y - 6, buttons: Btn.Use, crop: Crop.Corn });
    const crossed = new Set<number>();
    for (let i = 0; i < 12; i++) {
      w.step();
      for (const { id, struck } of w.projectiles) if (struck > 0) crossed.add(id);
    }
    expect(crossed.size).toBeGreaterThan(0);
    // The two in front, and somebody behind them.
    expect(foes.filter(({ hp }, i) => hp < whole[i]).length).toBeGreaterThan(2);
  });

  it('escasez tiene el almacén lleno, cosas en el suelo y una planta que muerde el corazón si nadie va', () => {
    const w = buildWorld(SCENARIOS.escasez);
    expect(w.room()).toBe(0);
    const { beastHp } = w;
    const lying = (): number => w.pickups.reduce((sum, { lives }) => sum + lives.length, 0);
    const before = lying();
    expect(new Set(w.pickups.map((k) => k.crop)).size).toBe(2);
    expect(w.plots[0]).toMatchObject({ stage: Stage.Ripe, crop: Crop.Corn });
    expect(w.clock).toBeGreaterThan(0);
    for (let i = 0; i < 6 * TICK_RATE; i++) w.step();
    expect(lying()).toBe(before / 2);
    expect(w.beastHp).toBeLessThan(beastHp);
  });

  it('noche-48 llena el tope con todos los tipos y cabe entera en un snapshot', () => {
    const w = buildWorld(SCENARIOS['noche-48']);
    expect(w).toMatchObject({ phase: Phase.Playing, night: true });
    expect(w.enemies).toHaveLength(MAX_ENEMIES);
    expect(new Set(w.enemies.map((e) => e.kind)).size).toBe(
      COMERS.filter((kind) => ENEMIES[kind].family !== 'boss').length,
    );
    expect(decodeSnapshot(encodeSnapshot(w)).enemies.size).toBe(MAX_ENEMIES);
  });

  it('reina-48 llena el tope con la Reina entre todos, y el equipo entero a su alrededor', () => {
    const w = buildWorld(SCENARIOS['reina-48']);
    expect(w.enemies).toHaveLength(MAX_ENEMIES);
    const queen = w.enemies.find(({ kind }) => kind === EnemyKind.NestQueen)!;
    expect([w.leg, w.night, w.players.size, w.plots.length]).toEqual([Leg.LastNight, true, 4, PLOTS_OPEN[3]]);
    for (const { mover } of w.players.values())
      expect(Math.hypot(mover.x - queen.x, mover.y - queen.y)).toBeLessThan(120);
  });

  it('pelea-48 junta al equipo entero, todos los enemigos y todo maduro', () => {
    const w = buildWorld(SCENARIOS['pelea-48']);
    expect(w).toMatchObject({ phase: Phase.Playing, night: true });
    expect(w.players.size).toBe(MAX_PLAYERS);
    expect(w.enemies).toHaveLength(MAX_ENEMIES);
    expect(w.plots.every((p) => p.stage === Stage.Ripe && p.t === 0)).toBe(true);
    expect(new Set(w.plots.map((p) => p.crop))).toEqual(new Set(w.seeds));
    expect(w.stock).toEqual(buildWorld(SCENARIOS.granja).stock);
    // Each one on a side of the heart, all of them close to it.
    const players = [...w.players.values()].map((p) => p.mover);
    expect(new Set(players.map((m) => `${Math.sign(m.x)} ${Math.sign(m.y)}`)).size).toBe(MAX_PLAYERS);
    for (const m of players) expect(Math.hypot(m.x, m.y)).toBeGreaterThan(40);
    for (const m of players) expect(Math.hypot(m.x, m.y)).toBeLessThan(80);
  });

  it('en amanecer se va del pueblo, y empieza el día 4 en otro bioma, con plantas a mitad de cada fase', () => {
    const w = buildWorld(SCENARIOS.amanecer);
    expect([w.day, w.night, w.biome]).toEqual([3, false, Biome.Forest]);
    expect(w.room()).toBe(0);
    for (let i = 0; i < 15; i++) w.step();
    expect([w.day, w.night, w.biome]).toEqual([4, false, Biome.Volcano]);
    for (const stage of [Stage.Growing, Stage.Ripe])
      expect(w.plots.some((plot) => plot.stage === stage && plot.t > sec(2))).toBe(true);
  });

  it('en pueblo-lejos la bestia está tumbada junto al pueblo, y quien juega sigue en el caparazón', () => {
    const w = buildWorld(SCENARIOS['pueblo-lejos']);
    expect([w.leg, w.village.relics.length]).toEqual([Leg.Village, 1]);
    const { x, y } = w.players.get(0)!.mover;
    expect(Math.hypot(x, y)).toBeLessThan(100);
  });

  it.each(['pueblo', 'pueblo-4'] as const)(
    'en %s está todo por entregar, y con el almacén basta para una obra',
    (name) => {
      const w = buildWorld(SCENARIOS[name]);
      expect([w.leg, w.enemies]).toEqual([Leg.Village, []]);
      expect(w.village).toEqual({ ...RUINS, relics: [Biome.Forest] });
      const me = w.players.get(0)!;
      for (const crop of [0, 0, 0, 0, 1, 1, 2] as const) {
        expect(w.events.some(({ type }) => type === Ev.Built)).toBe(false);
        me.interactCd = 0;
        w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });
      }
      expect(w.village.works[Building.Granary]?.level).toBe(1);
    },
  );

  it('en obra solo falta la cosecha del primer nivel, y en pueblo-en-pie ya no falta nada y es tarde', () => {
    const works = buildWorld(SCENARIOS.obra);
    expect(works.village).toEqual({
      ...RUINS,
      relics: [Biome.Forest],
      works: { [Building.Granary]: { level: 0, given: [], relic: true } },
    });
    const stands = buildWorld(SCENARIOS['pueblo-en-pie']);
    expect(stands.village.works[Building.Granary]?.level).toBe(BUILDINGS[Building.Granary].levels.length);
    expect([stands.leg, stands.players.size, stands.clock > DAY_TICKS / 2]).toEqual([Leg.Village, 4, true]);
  });

  it('en anochecer cae la noche a los quince ticks, con enemigos ya en el prado', () => {
    const w = buildWorld(SCENARIOS.anochecer);
    expect(w).toMatchObject({ day: 2, night: false });
    expect(w.enemies.length).toBeGreaterThan(10);
    expect(w.stock).toEqual(buildWorld(SCENARIOS.granja).stock);
    expect(w.plots.some((p) => p.stage === Stage.Restless)).toBe(true);
    let ticks = 0;
    for (; !w.night && ticks < TICK_RATE; ticks++) w.step();
    expect(ticks).toBe(TICK_RATE / 2);
  });

  it('en juntos los cuatro se tocan, de noche y sin nadie más', () => {
    const w = buildWorld(SCENARIOS.juntos);
    expect(w).toMatchObject({ phase: Phase.Playing, night: true, enemies: [] });
    const all = [...w.players.values()].map((p) => p.mover);
    expect(all).toHaveLength(MAX_PLAYERS);
    const apart = all.flatMap((a, i) => all.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
    expect(Math.max(...apart)).toBeLessThan(33);
    expect(Math.min(...apart)).toBeGreaterThan(15);
  });

  it('enemigos trae uno de cada', () => {
    const w = buildWorld(SCENARIOS.enemigos);
    expect(w.enemies.map((e) => e.kind).toSorted((a, b) => a - b)).toEqual(COMERS);
  });

  it('nidos enseña uno cerrado, otro que arde y se abre, y otro del que ya salen', () => {
    const w = buildWorld(SCENARIOS.nidos);
    expect(w.night).toBe(false);
    const [shut, burning, open] = w.enemies;
    expect([shut, burning, open].map((e) => e.state)).toEqual(['shut', 'shut', 'open']);
    for (let i = 0; i < 2 * TICK_RATE; i++) w.step();
    expect([shut.state, burning.state]).toEqual(['shut', 'open']);
    expect(w.enemies.length).toBeGreaterThan(6);
    // The first one is within reach of somebody.
    expect(Math.hypot(w.players.get(0)!.mover.x - shut.x, w.players.get(0)!.mover.y - shut.y)).toBeLessThan(80);
  });

  it('en derrota la bestia cae en menos de dos segundos si nadie actúa', () => {
    const w = buildWorld(SCENARIOS.derrota);
    expect(w.phase).toBe(Phase.Playing);
    for (let i = 0; i < 2 * TICK_RATE; i++) w.step();
    expect(w.phase).toBe(Phase.Lost);
  });

  it('estres mantiene la carga máxima durante diez segundos', () => {
    const w = buildWorld(SCENARIOS.estres);
    expect(w.plots.every((p) => p.stage === Stage.Ripe)).toBe(true);
    expect(w.players.size).toBe(MAX_PLAYERS);
    let shots = 0;
    for (let second = 1; second <= 10; second++) {
      play(w, 1);
      shots += w.projectiles.length;
      expect(w.enemies.length).toBeGreaterThanOrEqual(MAX_ENEMIES);
      expect(w.phase).toBe(Phase.Playing);
      expect([...w.players.values()].some((p) => p.downed)).toBe(false);
    }
    expect(shots / 10).toBeGreaterThan(15);
  });

  it('en ausente los enemigos pasan de largo a su lado y nadie pierde vida por él', () => {
    const w = buildWorld(SCENARIOS.ausente);
    play(w, 6);
    expect(w.players.get(1)).toMatchObject({ absent: true, hp: PLAYER.hp });
  });

  it('en cuatro-jugadores el equipo levanta al caído', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    expect(w.players.size).toBe(MAX_PLAYERS);
    const fallen = [...w.players.values()].find((p) => p.downed)!;
    const { beastHp } = w;
    play(w, 6);
    expect(fallen.downed).toBe(false);
    // Some tick may bite meanwhile, but nobody got up alone.
    expect(w.beastHp).toBeGreaterThan(beastHp - PLAYER.selfReviveBeastCost);
  });
});
