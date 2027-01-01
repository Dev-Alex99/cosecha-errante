import { describe, expect, it } from 'vitest';
import { BEAST, Crop, Deed, EnemyKind, Ev, MOUTH, PLOTS, Phase, Stage, World, type Snapshot } from '@ce/shared';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { TEACHES, isOn, orderOf, type Now, type Then } from '../src/guide/lessons.ts';
import type { LessonName } from '../src/guide/names.ts';
import { seenBy } from './follower.ts';

/** Four that play, the first one far from the rest, on a farm with nothing on it. */
function moment(change: (s: Snapshot, w: World) => void = () => {}, over: Partial<Now> = {}): Now {
  const w = new World(1);
  for (let id = 0; id < 4; id++) w.addPlayer(id);
  w.start();
  w.enemies = [];
  w.food = 50;
  const s = seenBy(w);
  s.players.forEach((p, i) => Object.assign(p, i === 0 ? { x: 0, y: 40 } : { x: -280, y: 0 }));
  change(s, w);
  return {
    s,
    me: s.players[0],
    x: s.players[0].x,
    y: s.players[0].y,
    crop: Crop.Corn,
    seeds: w.seeds,
    barn: 10,
    covered: false,
    waits: false,
    kept: null,
    knows: () => true,
    ...over,
  };
}
const at = (name: LessonName, now: Now) => TEACHES[name].at(now);
const say = (name: LessonName, now: Now): string => TEACHES[name].say(now).text;
const plots =
  (stage: number, ...which: number[]) =>
  (s: Snapshot) => {
    for (const i of which) Object.assign(s.plots[i], { stage, crop: Crop.Corn });
  };
/** One enemy, as the client sees it. */
const enemy =
  (kind: number, x: number, y: number, state?: string) =>
  (s: Snapshot, w: World): void => {
    const { id } = w.spawnEnemy(kind as EnemyKind, x, y, true)!;
    const view = seenBy(w).enemies.get(id)!;
    s.enemies.set(id, state ? Object.assign(view, { state }) : view);
  };

/** What has just been done, against how it was a moment ago. */
const done = (name: LessonName, now: Now, over: Partial<Then> = {}): boolean =>
  TEACHES[name].done({ ...now, before: now.s, did: Deed.None, last: Deed.None, asked: true, ...over });

describe('cuándo pide cada cosa, y dónde', () => {
  it('de comer, mientras le quepa y haya algo que darle', () => {
    expect(at('feed', moment())).toBe(MOUTH);
    expect(
      at(
        'feed',
        moment((s) => void s.stock.fill(0)),
      ),
    ).toBeNull();
    expect(
      at(
        'feed',
        moment((s) => void (s.food = BEAST.foodMax - 2)),
      ),
    ).toBeNull();
  });

  it('lo que está más cerca, y no lo que ya tiene a alguien encima', () => {
    const [near, away] = [PLOTS[3], PLOTS[0]];
    const by = (change: object) =>
      at(
        'water',
        moment(
          (s) => {
            plots(Stage.Dry, 0, 3)(s);
            for (const p of s.players) p.y = 5000;
            Object.assign(s.players[1], { x: near.x, y: near.y }, change);
          },
          { x: near.x, y: near.y + 20 },
        ),
      );
    expect(by({ y: 5000 })).toBe(near);
    expect(by({})).toBe(away);
    expect(by({ absent: true })).toBe(near);
    expect(by({ downed: true })).toBe(near);
  });

  it('a los que están en el mismo sitio, a cada uno lo suyo', () => {
    const together = moment((s) => {
      plots(Stage.Empty, 0, 5)(s);
      for (const p of s.players) Object.assign(p, { x: 0, y: 40 });
    });
    expect(at('feed', together)).toBe(MOUTH);
    expect(at('feed', { ...together, me: together.s.players[1] })).toBeNull();
  });

  it('no cambia de bancal por un paso, y sí si el otro queda mucho más cerca', () => {
    const middle = (PLOTS[0].x + PLOTS[1].x) / 2;
    const ask = (x: number) => {
      const now = moment(undefined, { x, y: PLOTS[0].y, kept: PLOTS[0] });
      for (const one of now.s.plots) Object.assign(one, { stage: Stage.Growing });
      plots(Stage.Empty, 0, 1)(now.s);
      return at('plant', now);
    };
    const side = Math.sign(PLOTS[1].x - PLOTS[0].x);
    expect(ask(middle + side * 3)).toBe(PLOTS[0]);
    expect(ask(middle + side * 12)).toBe(PLOTS[1]);
  });

  it('nada de un bancal helado', () => {
    const now = moment((s) => {
      for (const one of s.plots) Object.assign(one, { stage: Stage.Growing });
      Object.assign(s.plots[4], { stage: Stage.Ripe, frozen: true });
    });
    expect(at('harvest', now)).toBeNull();
    now.s.plots[4].frozen = false;
    expect(at('harvest', now)).toBe(PLOTS[4]);
  });

  it('un nido, de día, cerrado y con qué abrirlo', () => {
    const nest = (change: (s: Snapshot) => void = () => {}, state?: string) =>
      at(
        'nest',
        moment((s, w) => {
          enemy(EnemyKind.Nest, 100, 0, state)(s, w);
          change(s);
        }),
      );
    expect(nest()).toMatchObject({ x: 100, y: 0 });
    expect(nest((s) => void (s.night = true))).toBeNull();
    expect(nest(undefined, 'open')).toBeNull();
    expect(nest((s) => void Object.assign(s.stock, { [Crop.Chili]: 0, [Crop.Pumpkin]: 0 }))).toBeNull();
    expect(at('nest', moment(enemy(EnemyKind.Tick, 100, 0)))).toBeNull();
  });

  it('con lo que ya lleva en la mano, si vale', () => {
    const now = moment(enemy(EnemyKind.Nest, 100, 0));
    expect(say('nest', now)).toBe('Elige chile para el nido');
    expect(say('nest', { ...now, crop: Crop.Pumpkin })).toBe('Abre el nido con calabaza');
    const mouth = { x: MOUTH.x, y: MOUTH.y };
    now.s.stock[Crop.Pumpkin] = 1;
    expect(say('feed', { ...now, ...mouth, crop: Crop.Pumpkin })).toBe('Dame calabaza, que tengo hambre');
    expect(say('feed', now)).toBe('Acércate, que tengo hambre');
    // As close to its head as anybody can get.
    expect(say('feed', { ...now, x: 288, y: 25, crop: Crop.Pumpkin })).toBe('Dame calabaza, que tengo hambre');
    // Whoever throws it does it from where they are, with something that there is.
    const afar = { ...now, x: MOUTH.x - 50, y: MOUTH.y + 92, mouthReach: 110 };
    expect(TEACHES.feed.say({ ...afar, crop: Crop.Pumpkin })).toEqual({
      press: 'interact',
      text: 'Dame calabaza, que tengo hambre',
    });
    now.s.stock[Crop.Corn] = 0;
    expect(say('feed', { ...afar, crop: Crop.Corn })).toBe('Elige chile para mí');
    for (const near of [{ mouthReach: 0 }, { mouthReach: 100 }])
      expect(say('feed', { ...afar, ...near })).toBe('Acércate, que tengo hambre');
  });

  it('sin nada que darle, tiene hambre de lo que haya en la granja', () => {
    const hungry = (stage: number, kept: Now['kept'] = null, food = 5): [Now['kept'], string] => {
      const now = moment((s) => {
        for (const one of s.plots) Object.assign(one, { stage: Stage.Growing });
        s.stock.fill(0);
        s.food = food;
        plots(stage, 4)(s);
      });
      const place = at('hungry', { ...now, kept });
      return [place, place ? say('hungry', { ...now, kept: place }) : ''];
    };
    expect(hungry(Stage.Ripe)).toEqual([PLOTS[4], 'Cosecha algo, que tengo hambre']);
    expect(hungry(Stage.Dry)).toEqual([PLOTS[4], 'Riega esa, que tengo hambre']);
    expect(hungry(Stage.Empty)).toEqual([PLOTS[4], 'Planta más, que tengo hambre']);
    // It starts to ask with little, and once it asks it goes on until it has eaten well.
    const between = (BEAST.contentUntil + BEAST.wellFed) / 2;
    expect(hungry(Stage.Ripe, null, between)[0]).toBeNull();
    expect(hungry(Stage.Ripe, PLOTS[4], between)[0]).toBe(PLOTS[4]);
  });

  it('quien ya va a cosechar para ella sigue, aunque otro traiga algo, y con lo que sale se lo da', () => {
    const now = moment((s) => void (s.food = 5));
    const going = { ...now, kept: PLOTS[4] };
    for (const stage of [Stage.Ripe, Stage.Restless]) {
      plots(stage, 4)(now.s);
      expect(at('hungry', now)).toBe(MOUTH);
      expect(at('hungry', going)).toBe(PLOTS[4]);
      expect(say('hungry', going)).toBe('Cosecha algo, que tengo hambre');
    }
    now.s.plots[4].stage = Stage.Empty;
    expect(at('hungry', going)).toBe(MOUTH);
  });

  it('defender el corazón, de noche y con alguien de quien defenderlo', () => {
    const heart = (night: boolean, kind?: number) =>
      at(
        'heart',
        moment((s, w) => {
          s.night = night;
          if (kind !== undefined) enemy(kind, 200, 0)(s, w);
        }),
      );
    expect(heart(true)).toBeNull();
    expect(heart(false, EnemyKind.Tick)).toBeNull();
    expect(heart(true, EnemyKind.Tick)).toEqual({ x: 0, y: 0 });
    // A nest does not go for it.
    expect(heart(true, EnemyKind.Nest)).toBeNull();
  });

  it('el almacén lleno, si algo espera en el suelo y ella tiene hambre', () => {
    const full = (left: number, food = 50) =>
      moment((s, w) => {
        w.dropPickup(Crop.Corn, 0, 0);
        s.stock.fill(0);
        s.stock[Crop.Corn] = left;
        s.pickups = seenBy(w).pickups;
        s.food = food;
      });
    expect(at('full', full(10))).toBe(MOUTH);
    expect(at('full', full(9))).toBeNull();
    expect(at('full', full(10, BEAST.foodMax))).toBeNull();
    const now = full(10);
    now.s.pickups.clear();
    expect(at('full', now)).toBeNull();
  });

  it('una planta despierta, si no va ya al corazón, que eso lo dice la alarma', () => {
    const [alarm] = Object.keys(ENEMY_CARDS[EnemyKind.Corn].alarms!);
    expect(at('awakened', moment(enemy(EnemyKind.Corn, 50, 40)))).toMatchObject({ x: 50, y: 40 });
    expect(at('awakened', moment(enemy(EnemyKind.Corn, 50, 40, alarm)))).toBeNull();
    expect(at('awakened', moment(enemy(EnemyKind.Tick, 50, 40)))).toBeNull();
  });

  it('un compañero caído, que no sea uno mismo ni quien se ha ido', () => {
    const fallen = (i: number, change: object = {}) =>
      at(
        'fallen',
        moment((s) => void Object.assign(s.players[i], { x: 30, y: 30, downed: true }, change)),
      );
    expect(fallen(2)).toMatchObject({ id: 2 });
    expect(fallen(2, { absent: true })).toBeNull();
    expect(fallen(0)).toBeNull();
    expect(at('fallen', moment())).toBeNull();
  });

  it('lo que se dispara, cuando ya se sabe abrir un nido', () => {
    expect(at('spent', moment())).not.toBeNull();
    expect(at('spent', moment(undefined, { knows: () => false }))).toBeNull();
  });

  it('el tercero del grupo empieza por el nido; si alguien se va, quien ocupa ahora ese sitio', () => {
    const { s } = moment();
    const first = (i: number): LessonName =>
      orderOf({ s, me: s.players[i] }).find((name) => ['feed', 'nest'].includes(name))!;
    expect([0, 1, 2, 3].map(first)).toEqual(['feed', 'feed', 'nest', 'feed']);
    s.players[1].absent = true;
    expect(first(3)).toBe('nest');
  });

  it('solo en una partida en marcha', () => {
    expect([Phase.Lobby, Phase.Playing].map((phase) => isOn({ phase }))).toEqual([false, true]);
  });
});

describe('cuándo se da por hecho', () => {
  it.each([
    ['feed', Deed.Feed],
    ['plant', Deed.Plant],
    ['water', Deed.Water],
    ['nest', Deed.Use],
    ['harvest', Deed.Harvest],
  ] as const)('%s: al hacerlo, y no al hacer otra cosa', (name, deed) => {
    expect(done(name, moment(), { did: deed })).toBe(true);
    expect(done(name, moment(), { did: Deed.Fire })).toBe(false);
  });

  it('los parásitos: de noche, cada disparo; de día, cuando no queda ninguno cerca', () => {
    const none = moment(),
      one = moment(enemy(EnemyKind.Tick, 30, 40));
    const night = moment((s) => void (s.night = true));
    expect(done('shoot', night, { did: Deed.Fire })).toBe(true);
    expect(done('shoot', night, { did: Deed.Use })).toBe(true);
    expect(done('shoot', night)).toBe(false);
    expect(done('shoot', none, { before: one.s, last: Deed.Fire })).toBe(true);
    expect(done('shoot', none, { before: one.s, last: Deed.Plant })).toBe(false);
    expect(done('shoot', one, { before: one.s, last: Deed.Fire })).toBe(false);
    expect(done('shoot', none, { last: Deed.Fire })).toBe(false);
  });

  it('el hambre, al darle de comer hasta que come bien', () => {
    const little = moment((s) => void (s.food = 5)),
      much = moment((s) => void (s.food = BEAST.wellFed + 1));
    const fed: Partial<Then> = { before: little.s, last: Deed.Feed };
    expect(done('hungry', much, fed)).toBe(true);
    expect(done('hungry', much, { ...fed, asked: false })).toBe(false);
    expect(done('hungry', much, { ...fed, last: Deed.Plant })).toBe(false);
    expect(done('hungry', much, { ...fed, before: much.s })).toBe(false);
    expect(done('hungry', little, fed)).toBe(false);
  });

  it('el corazón, al disparar cerca de él y de noche', () => {
    const night = moment((s) => void (s.night = true));
    expect(done('heart', night, { did: Deed.Fire })).toBe(true);
    expect(done('heart', night)).toBe(false);
    expect(done('heart', night, { did: Deed.Fire, x: 260 })).toBe(false);
    expect(done('heart', moment(), { did: Deed.Fire })).toBe(false);
  });

  it('la planta inquieta, al cosecharla uno mismo', () => {
    const before = moment(plots(Stage.Restless, 2)),
      after = moment(plots(Stage.Empty, 2), { x: PLOTS[2].x, y: PLOTS[2].y + 10 });
    const cut: Partial<Then> = { before: before.s, last: Deed.Harvest };
    expect(done('restless', after, cut)).toBe(true);
    expect(done('restless', after, { ...cut, last: Deed.Fire })).toBe(false);
    expect(done('restless', after, { ...cut, x: PLOTS[2].x + 200 })).toBe(false);
    expect(done('restless', before, cut)).toBe(false);
  });

  it('el almacén, al gastar algo cuando estaba lleno', () => {
    const before = moment((s, w) => {
      w.dropPickup(Crop.Corn, 0, 0);
      s.pickups = seenBy(w).pickups;
      s.stock.fill(0);
      s.stock[Crop.Corn] = 10;
    });
    const after = moment();
    expect(done('full', after, { before: before.s, did: Deed.Feed })).toBe(true);
    expect(done('full', after, { before: before.s, did: Deed.Use })).toBe(true);
    expect(done('full', after, { before: before.s, did: Deed.Plant })).toBe(false);
    expect(done('full', after, { did: Deed.Feed })).toBe(false);
  });

  it('una planta despierta, al caer; un compañero, al levantarse a su lado', () => {
    const event = (type: number, a: number, x = 0): Now =>
      moment((s) => void (s.events = [{ type, a, x, y: 40 } as Snapshot['events'][number]]));
    expect(done('awakened', event(Ev.Kill, EnemyKind.Corn))).toBe(true);
    expect(done('awakened', event(Ev.Kill, EnemyKind.Tick))).toBe(false);
    expect(done('awakened', event(Ev.Revive, EnemyKind.Corn))).toBe(false);
    expect(done('fallen', event(Ev.Revive, 1))).toBe(true);
    expect(done('fallen', event(Ev.Revive, 1, 200))).toBe(false);
    expect(done('fallen', event(Ev.Kill, 1))).toBe(false);
  });
});
