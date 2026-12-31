import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BARN,
  Btn,
  CORN_SHOT,
  Crop,
  Deed,
  ENEMIES,
  EnemyKind,
  Ev,
  MINDS,
  MOUTH,
  PLOTS,
  Shot,
  Stage,
  TICK_RATE,
  Upgrade,
  World,
  computeStats,
  runState,
  type EnemyState,
} from '@ce/shared';
import type { Act } from '../src/entities/card.ts';
import { SWALLOWS, beast } from '../src/entities/beast.ts';
import { cardOf } from '../src/entities/events.ts';
import { CROP_CARDS, ENEMY_CARDS } from '../src/entities/index.ts';
import { deedCard } from '../src/entities/player.ts';
import { table } from './table.ts';
import './all-cards.ts';

const heard = vi.hoisted((): string[] => []);
const places = vi.hoisted((): Record<string, { x?: number; y?: number }> => ({}));
const ears = vi.hoisted(() => ({ x: NaN, y: NaN }));
vi.mock('../src/sound/audio.ts', () => ({
  play(cue: string, from: { x?: number; y?: number } = {}) {
    places[cue] = { x: from.x, y: from.y };
    // What the beast does goes on by itself.
    if (!cue.startsWith('beast') && cue !== 'silent') heard.push(cue);
  },
  silence() {},
  setScene() {},
  prepare() {},
  listenFrom: (x: number, y: number) => void Object.assign(ears, { x, y }),
}));

beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
  heard.length = 0;
});

it('lo que esta versión no conoce no se ve, y la partida sigue', () => {
  const { host, game, drawn, shown, deaths, deliver } = table();
  game.welcome(0, 2);
  deliver(4);
  const w = host.world;
  // The last of each: an enemy or a shot, and a crop.
  const NEW = 31 as never,
    CROP = 15 as never;
  const at = { x: 60, y: 0 };
  const known = w.spawnEnemy(EnemyKind.Tick, 200, 0)!;
  const enemy = { ...known, kind: NEW, ...at };
  const shot = { owner: 1, ...at, vx: 0, vy: 0, life: 99, damage: 0, hits: 1, struck: 0 };
  // As they come from a server that has them. Its own World is not run: it does not have them either.
  w.step = () => {
    w.tick++;
    w.enemies = [known, { ...enemy, id: 900, state: 'new' }, { ...known, id: 905, state: 'dancing' }];
    w.projectiles = [
      { ...shot, id: 901, kind: NEW },
      { ...shot, id: 902, kind: Shot.Pebble },
    ];
    w.pickups = [
      { ...at, id: 903, crop: CROP, lives: [9], stays: false },
      { ...at, id: 904, crop: Crop.Chili, lives: [9], stays: false },
    ];
    w.plots[0] = { stage: Stage.Dry, crop: CROP, t: 0, patience: 1, compost: false, wild: false, frozen: false };
    w.players.get(1)!.crop = NEW;
    Object.assign(w.players.get(0)!.mover, PLOTS[0]);
    const more = { ...at, target: 0 };
    for (const type of Object.values(Ev)) w.events.push({ type, ...more, a: 250 });
    w.events.push({ type: Ev.Kill, ...more, a: EnemyKind.Tick }, { type: 31, ...more, a: 0 });
    w.events.push({ type: Ev.Pickup, ...more, a: Crop.Chili });
  };
  // It knows its enemy and its state only while it writes, because here both sides share the registry.
  const step = host.step.bind(host);
  host.step = () => {
    const tick = ENEMIES[EnemyKind.Tick];
    Object.assign(ENEMIES, {
      [NEW]: { ...tick, states: { new: {} } },
      [EnemyKind.Tick]: { ...tick, states: { ...tick.states, dancing: {} } },
    });
    const out = step();
    Reflect.deleteProperty(ENEMIES, NEW);
    Object.assign(ENEMIES, { [EnemyKind.Tick]: tick });
    return out;
  };
  shown.length = 0;
  deliver(12);
  const { b, ghosts } = drawn.at(-1)!;
  expect(ghosts).toEqual([]);
  expect([...b.enemies.keys()]).toEqual([known.id]);
  expect([...b.shots.keys()]).toEqual([902]);
  expect([...b.pickups.keys()]).toEqual([904]);
  const nothing = { stage: Stage.Empty, crop: Crop.Corn, progress: 0 };
  expect(b.plots[0]).toEqual({ ...nothing, patient: false, compost: false, wild: false, frozen: false, waits: false });
  expect(b.players.map((p) => p.crop)).toEqual([Crop.Corn, Crop.Corn]);
  const of = (type: number, a: number): Act => cardOf({ type, ...at, a, target: 0 });
  expect(new Set(deaths.map(String))).toEqual(new Set([[EnemyKind.Tick, at.x, at.y].join()]));
  expect(shown).not.toContain(of(Ev.Kill, EnemyKind.Tick));
  expect(shown).toContain(of(Ev.Hit, 250));
  expect(shown).toContain(of(Ev.Pickup, Crop.Chili));
  expect(shown).not.toContain(of(Ev.Awaken, Crop.Corn));
});

it('un golpe se nota cuando se ve caer, no cuando llega la noticia', () => {
  const { host, game, drawn, shown, deliver } = table();
  game.welcome(0, 2);
  deliver(20);
  const w = host.world;
  w.hurtPlayer(w.players.get(0)!, 5);
  const hit = w.tick;
  const felt = (): boolean => shown.includes(cardOf({ type: Ev.PlayerHurt, x: 0, y: 0, a: 0, target: 0 }));
  while (!felt() && w.tick < hit + 30) deliver(1);
  expect(felt()).toBe(true);
  const { a, b, t } = drawn.at(-1)!;
  const seen = a.tick + t * (b.tick - a.tick);
  expect(seen).toBeGreaterThanOrEqual(hit);
  expect(seen).toBeLessThanOrEqual(hit + 2);
});

it('lo que cambia sin suceso se ve y se oye en su sitio', () => {
  const { host, game, shown, deliver } = table();
  game.welcome(0, 2);
  deliver(20);
  const { drop } = CROP_CARDS[Crop.Pumpkin].pickup;
  const { sound } = drop;
  // A name of its own, not to take it for another one still to be made.
  Object.assign(drop, { sound: 'dropped' });
  host.world.dropPickup(Crop.Pumpkin, 150, -20);
  const [{ x, y }] = host.world.pickups;
  deliver(12);
  Object.assign(drop, { sound });
  expect(shown).toContain(drop);
  // Positions travel in eighths of a unit.
  expect(Math.hypot(places.dropped.x! - x, places.dropped.y! - y)).toBeLessThan(0.2);
});

it('lo que hacen los demás se ve cuando la pantalla llega a ese momento, y no antes', () => {
  const { host, game, drawn, shown, deliver } = table();
  game.welcome(0, 2);
  deliver(20);
  host.world.emit(Ev.Plant, 0, 0, Crop.Corn);
  const { tick } = host.world;
  const card = cardOf({ type: Ev.Plant, x: 0, y: 0, a: Crop.Corn, target: 0 });
  for (let i = 0; i < 12 && !shown.includes(card); i++) deliver(1);
  expect(heard).toContain('plant');
  const { a, b, t } = drawn.at(-1)!;
  expect(a.tick + t * (b.tick - a.tick)).toBeGreaterThanOrEqual(tick);
});

it('se oye desde donde está el jugador, y cada cosa donde pasa', () => {
  const { host, game, controls, banners, deliver } = table();
  game.welcome(0, 2);
  Object.assign(host.world.players.get(0)!.mover, { x: -120, y: 40 });
  deliver(20);
  expect(ears).toEqual({ x: -120, y: 40 });
  host.world.emit(Ev.Boom, 80, -30, 0);
  host.world.emit(Ev.Awaken, 10, 20, Crop.Chili);
  deliver(12);
  expect(places.boom).toEqual({ x: 80, y: -30 });
  // Each plant has its own voice.
  expect([places.awakenChili, banners.at(-1)]).toEqual([{ x: 10, y: 20 }, '¡Chile despierta!']);
  Object.assign(controls, { buttons: Btn.Fire });
  game.frame(1 / 30);
  expect(places.shoot).toEqual({ x: -120, y: 40 });
});

it('elegir otro cultivo se nota una vez', () => {
  const { game, controls, marks, deliver } = table();
  game.welcome(0, 2);
  deliver(4);
  expect(marks).toEqual([]);
  controls.crop = Crop.Chili;
  deliver(4);
  expect(marks).toEqual(['choose']);
});

it.each([
  ['la honda', { buttons: Btn.Fire }, deedCard(Deed.Fire, Crop.Corn)!],
  ['esquivar', { buttons: Btn.Dash, mx: 127 }, deedCard(Deed.Dash, Crop.Corn)!],
  ['usar maíz', { buttons: Btn.Use, crop: Crop.Corn }, CROP_CARDS[Crop.Corn].use],
])('%s se ve y se oye al instante, y no otra vez cuando lo cuenta el servidor', (_, intent, act) => {
  const { game, controls, shown, deliver } = table();
  game.welcome(0, 2);
  deliver(4);
  shown.length = heard.length = 0;
  Object.assign(controls, intent);
  game.frame(1 / 30);
  Object.assign(controls, { buttons: 0, mx: 0 });
  expect(shown).toEqual([act]);
  expect(heard.filter((cue) => cue === act.sound)).toHaveLength(1);
  deliver(12);
  expect(heard.filter((cue) => cue === act.sound)).toHaveLength(1);
});

it('lo que se dibuja y las pistas se ponen al día en cada cuadro', () => {
  const { host, game, controls, drawn, hints, tight, cleared, view, deliver } = table();
  // The second seat, so that taking anybody else for this player shows.
  game.welcome(1, 2);
  const w = host.world,
    { mover } = w.players.get(1)!;
  Object.assign(mover, { x: 0, y: 40 });
  deliver(6);
  expect(drawn.at(-1)).toMatchObject({ me: 1, x: 0, y: 40, hintPlot: -1 });
  expect(hints.at(-1)).toBe('');
  Object.assign(mover, PLOTS[0]);
  controls.crop = Crop.Chili;
  deliver(30);
  const f = drawn.at(-1)!;
  expect(f).toMatchObject({ me: 1, hintPlot: 0 });
  // The interface gets out of the way of what has just been drawn.
  expect(cleared.at(-1)).toEqual([expect.objectContaining({ me: 1, x: f.x, y: f.y, b: f.b }), view.sight]);
  expect([f.x, f.y].map(Math.round)).toEqual([PLOTS[0].x, PLOTS[0].y]);
  expect(f.aim).toBeCloseTo(Math.atan2(-PLOTS[0].y, 50 - PLOTS[0].x));
  expect(hints.at(-1)).toBe('E · Plantar chile');
  w.plots[0] = { stage: Stage.Dry, crop: Crop.Corn, t: 0, patience: 1, compost: false, wild: false, frozen: false };
  deliver(4);
  expect(hints.at(-1)).toBe('E · Regar maíz');
  expect(tight.at(-1)).toBe(false);
  w.plots[0] = { stage: Stage.Ripe, crop: Crop.Corn, t: 0, patience: 1, compost: false, wild: false, frozen: false };
  deliver(4);
  // The store starts full.
  expect(hints.at(-1)).toBe('E · Cosechar maíz · al suelo: no cabe');
  expect(tight.at(-1)).toBe(true);
  w.stock[Crop.Corn] -= 2;
  deliver(4);
  expect(hints.at(-1)).toBe('E · Cosechar maíz · caben 2 de 3');
  w.stock.fill(0);
  w.stock[Crop.Chili] = 1;
  deliver(4);
  expect(hints.at(-1)).toBe('E · Cosechar maíz');
  w.plots[0] = {
    stage: Stage.Restless,
    crop: Crop.Corn,
    t: 0,
    patience: 1,
    compost: false,
    wild: false,
    frozen: false,
  };
  deliver(4);
  expect(hints.at(-1)).toBe('E · ¡Arrancar maíz ya! (doble)');
  w.stock[Crop.Chili] = 6;
  deliver(4);
  expect(hints.at(-1)).toBe('E · ¡Arrancar maíz ya! (doble) · caben 4 de 6');
  expect(tight.at(-1)).toBe(true);
  // With the upgrades of whoever looks, and not with those of the other player.
  const upgraded = (id: number, stage: number, chilli = 0): string => {
    for (const p of w.players.values())
      p.upgrades = p.id === id ? [Upgrade.GoodHand, Upgrade.Patience, Upgrade.BigRation] : [];
    game.updateRun(runState(w, 0));
    w.plots[0] = { stage, crop: Crop.Corn, t: 0, patience: 1, compost: false, wild: false, frozen: false };
    w.stock.fill(0);
    w.stock[Crop.Chili] = chilli;
    deliver(4);
    return hints.at(-1)!;
  };
  expect(upgraded(1, Stage.Restless)).toBe('E · ¡Arrancar maíz ya! (triple)');
  expect(upgraded(0, Stage.Restless)).toBe('E · ¡Arrancar maíz ya! (doble)');
  // Twice as much still fits, and three times does not.
  expect(upgraded(1, Stage.Restless, BARN - 7)).toBe('E · ¡Arrancar maíz ya! (triple) · caben 7 de 9');
  expect(tight.at(-1)).toBe(true);
  expect(upgraded(0, Stage.Restless, BARN - 7)).toBe('E · ¡Arrancar maíz ya! (doble)');
  expect(tight.at(-1)).toBe(false);
  expect(upgraded(1, Stage.Dry)).toBe('E · Regar maíz: inquieta 9 s');
  expect(upgraded(0, Stage.Dry)).toBe('E · Regar maíz');
  w.stock[Crop.Chili] = 6;
  // At the mouth, and from there to its head, nothing on the ground is offered.
  for (const at of [
    { x: MOUTH.x, y: MOUTH.y },
    { x: 288, y: 25 },
  ]) {
    Object.assign(mover, at);
    deliver(30);
    expect(drawn.at(-1)!.hintPlot).toBe(-1);
    expect(hints.at(-1)).toMatch(/^E · Dar chile: \+\d+ de comida, corre \d+ s más$/);
  }
  expect(tight.at(-1)).toBe(false);
});

it('lo que cae al suelo con el almacén lleno se dice cuando se ve caer', () => {
  const { host, game, tight, deliver } = table();
  game.welcome(0, 2);
  deliver(6);
  heard.length = 0;
  host.world.dropPickup(Crop.Corn, 0, 60);
  // The last snapshot knows it before.
  while (!heard.includes('drop')) {
    expect(tight.at(-1)).toBe(false);
    deliver(1);
  }
  expect(tight.at(-1)).toBe(true);
});

it('la cura espera a que la bestia trague, y no retrasa lo que pasa mientras', () => {
  const { host, game, shown, deliver } = table();
  const { world } = host;
  game.welcome(0, 2);
  world.beastHp = 100;
  deliver(10);
  shown.length = 0;
  world.beastHp += 4;
  deliver(2);
  world.emit(Ev.Boom, 0, 0, 0);
  const boom = cardOf({ type: Ev.Boom, x: 0, y: 0, a: 0, target: 0 });
  /** Ticks until it is seen. */
  const seen = (act: Act): number => {
    let ticks = 0;
    while (!shown.includes(act) && ticks < 60) {
      deliver(1);
      ticks++;
    }
    return ticks;
  };
  expect(seen(boom)).toBeLessThan(SWALLOWS - 2);
  expect(shown).not.toContain(beast.heal);
  expect(seen(beast.heal)).toBeLessThanOrEqual(SWALLOWS);
});

it('lo que empieza a hacer cada uno suena', () => {
  const { host, game, born, deliver } = table();
  game.welcome(0, 2);
  deliver(4);
  heard.length = 0;
  const { id } = host.world.spawnEnemy(EnemyKind.Tick, 200, 0)!;
  deliver(8);
  expect(born).toEqual([id]);
  const { birth, sounds } = ENEMY_CARDS[EnemyKind.Tick];
  // Walking says nothing, on purpose.
  expect(heard).toEqual([birth.sound, sounds.walk].filter((cue) => cue !== 'silent'));
});

describe('la tecla que ahora no sirve de nada', () => {
  const pressed = (buttons: number, prepare: (w: World) => void, ticks = 1): string[] => {
    const { host, game, controls, marks, deliver } = table();
    prepare(host.world);
    game.welcome(0, 2);
    deliver(20);
    marks.length = 0;
    controls.buttons = buttons;
    for (let i = 0; i < ticks; i++) game.frame(1 / 30);
    return marks;
  };
  const empty = (w: World): void => void w.stock.fill(0);
  const atMouth = (w: World): void => void Object.assign(w.players.get(0)!.mover, { x: MOUTH.x, y: MOUTH.y });

  it('avisa una vez, aunque siga apretada', () => {
    expect(pressed(Btn.Use, empty, 5)).toEqual(['denied']);
    expect(pressed(Btn.Use, () => {})).toEqual([]);
  });

  it('en la boca, sin nada que dar o con la bestia llena; lejos de ella, no', () => {
    const both = (w: World): void => {
      atMouth(w);
      empty(w);
    };
    const full = (w: World): void => {
      atMouth(w);
      w.food = 100;
      // Nobody eats.
      w.step = () => {
        w.tick++;
      };
    };
    expect(pressed(Btn.Interact, both)).toEqual(['denied']);
    expect(pressed(Btn.Interact, full)).toEqual(['denied']);
    expect(pressed(Btn.Interact, atMouth)).toEqual([]);
    expect(pressed(Btn.Interact, empty)).toEqual([]);
    expect(pressed(Btn.Fire, both)).toEqual([]);
  });
});

it.each([
  [2, []],
  [1, ['Último maíz']],
])('al usar un cultivo del que quedan %i se avisa solo si es el último', (left, texts) => {
  const { host, game, controls, banners, deliver } = table();
  host.world.stock[Crop.Corn] = left;
  game.welcome(0, 2);
  deliver(4);
  controls.buttons = Btn.Use;
  game.frame(1 / 30);
  expect(banners).toEqual(texts);
});

it('juega con las mejoras propias, no con las de otros ni con las que no conoce', () => {
  const { game } = table();
  game.welcome(0, 2);
  const run = (mine: number[], other: number[]): void =>
    game.updateRun({
      ...runState(new World(1), 0),
      players: [
        { id: 1, guest: 0, upgrades: other as never, offer: [], vote: null, road: null, ready: false },
        { id: 0, guest: 0, upgrades: mine as never, offer: [], vote: null, road: null, ready: false },
      ],
    });
  run([], [Upgrade.Trial]);
  expect(game.stats).toEqual(computeStats([]));
  run([250, Upgrade.Trial], []);
  expect(game.stats).toEqual(computeStats([Upgrade.Trial]));
});

it('dibuja el movimiento entre dos snapshots, no a saltos de uno a otro', () => {
  const { game, drawn, deliver } = table();
  game.welcome(0, 2);
  deliver(20);
  drawn.length = 0;
  deliver(10);
  expect(drawn.every((f) => f && f.a.tick < f.b.tick)).toBe(true);
});

describe('al volver a la partida', () => {
  it('sigue a la vista lo último que se vio, nunca el menú, y nada se mezcla con lo nuevo', () => {
    const { host, game, drawn, shown, deliver, shoot } = table();
    game.welcome(0, 2);
    deliver(20);
    shoot();
    deliver(2);
    const before = host.world.tick;
    // Time goes on without this player.
    for (let i = 0; i < 300; i++) host.step();
    drawn.length = 0;
    game.welcome(0, 2);
    game.frame(1 / 60);
    // A little behind, as always, to have two snapshots to draw between.
    expect(before - drawn[0]!.b.tick).toBeLessThanOrEqual(4);

    deliver(2);
    drawn.length = 0;
    deliver(2);
    for (let i = 0; i < 20; i++) game.frame(1 / 60);
    expect(drawn.every((f) => f && f.a.tick > before)).toBe(true);
    expect(shown).toEqual([]);
  });

  it('con la partida parada llega el mismo instante muchas veces, y se sigue dibujando en su sitio', () => {
    const { host, game, drawn, deliver } = table();
    game.welcome(0, 2);
    deliver(20);
    drawn.length = 0;
    for (const id of [0, 1]) host.setAbsent(id, true);
    deliver(40);
    for (let i = 0; i < 20; i++) game.frame(1 / 60);
    expect(drawn.every((f) => f && Number.isFinite(f.t) && f.a.tick >= f.b.tick - 2)).toBe(true);
  });
});

describe('los disparos propios', () => {
  it.each<[string, EnemyState, number]>([
    ['se para en un enemigo', {}, 0],
    ['pasa por encima del que no se puede tocar', { untouchable: true }, 1],
  ])('la honda %s, sin esperar al servidor', (_, state, left) => {
    const { host, game, controls, drawn, deliver } = table();
    const KIND = 30 as EnemyKind;
    Object.assign(ENEMIES, { [KIND]: { ...ENEMIES[EnemyKind.Tick], states: { still: state } } });
    Object.assign(MINDS, { [KIND]: { think() {} } });
    Object.assign(ENEMY_CARDS, { [KIND]: { ...ENEMY_CARDS[EnemyKind.Tick], sounds: { still: 'silent' } } });
    // Halfway to where they aim.
    const { x, y } = host.world.players.get(0)!.mover;
    host.world.spawnEnemy(KIND, (x + 50) / 2, y / 2);
    game.welcome(0, 2);
    deliver(4);
    controls.buttons = Btn.Fire;
    game.frame(1 / 30);
    controls.buttons = 0;
    for (let i = 0; i < 5; i++) game.frame(1 / 30);
    for (const registry of [ENEMIES, MINDS, ENEMY_CARDS]) Reflect.deleteProperty(registry, KIND);
    expect(drawn.at(-1)!.ghosts).toHaveLength(left);
  });

  it.each([
    ['maíz', Crop.Corn, CORN_SHOT.pellets, CORN_SHOT.life],
    // It lands when the rest of the screen gets there, and that is later.
    ['calabaza', Crop.Pumpkin, 1, 2 * TICK_RATE],
  ])('al usar %s se ven al instante los que no dependen del servidor', (_, crop, shown, life) => {
    const { game, controls, drawn, deliver } = table();
    game.welcome(0, 2);
    deliver(4);
    Object.assign(controls, { crop, buttons: Btn.Use });
    game.frame(1 / 30);
    controls.buttons = 0;
    const frames = drawn.length;
    expect(drawn.at(-1)!.ghosts).toHaveLength(shown);
    for (let i = 0; i < life; i++) game.frame(1 / 30);
    expect(drawn.length).toBeGreaterThan(frames);
    expect(drawn.at(-1)!.ghosts).toHaveLength(0);
  });
});

it('las teclas eligen entre los cultivos que el servidor dice que lleva la bestia', () => {
  const { controls, game, host } = table();
  game.updateRun({ ...runState(host.world, 0), seeds: [Crop.Pumpkin, Crop.Chili, Crop.Corn] });
  expect(controls.carried).toEqual([Crop.Pumpkin, Crop.Chili, Crop.Corn]);
});
