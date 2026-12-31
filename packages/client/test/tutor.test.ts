import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CROP_COUNT, Crop, Deed, EnemyKind, Leg, MOUTH, PLOTS, Phase, Stage, World, type Snapshot } from '@ce/shared';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { phraseOf } from '../src/guide/label.ts';
import { ORDER, TEACHES, type Now } from '../src/guide/lessons.ts';
import { Tutor, Watch } from '../src/guide/tutor.ts';
import { LESSONS, learn, learnt, type LessonName } from '../src/guide/names.ts';
import { isOfUse, lacks, settle } from '../src/learnt.ts';
import { Follower, seenBy } from './follower.ts';

function started(players: number, seed = 1): World {
  const w = new World(seed);
  for (let id = 0; id < players; id++) w.addPlayer(id);
  w.start();
  return w;
}
/** Whoever has corn in the hand, at the mouth of the beast. */
const pupilAt = (w: World, s: Snapshot): Now => ({
  s,
  me: s.players[0],
  x: MOUTH.x,
  y: MOUTH.y,
  crop: Crop.Corn,
  seeds: w.seeds,
  barn: w.shell().barn,
  covered: false,
  waits: false,
  kept: null,
  knows: () => false,
});
const but = (...names: LessonName[]): Set<LessonName> => new Set(LESSONS.filter((name) => !names.includes(name)));

/** One player who does whatever the test says, and what the beast tells them. */
function pupil(known: Set<LessonName>) {
  const w = started(1);
  const tutor = new Tutor(known),
    watch = new Watch();
  const learnt: [LessonName, boolean][] = [];
  tutor.onLearn = (...one) => void learnt.push(one);
  const me = w.players.get(0)!;
  /** The next moment, with something done in it and the world changed before it is seen. */
  function see(change: (s: Snapshot) => void = () => {}, covered = false, waits = false) {
    w.tick++;
    const s = seenBy(w);
    change(s);
    const { x, y } = me.mover;
    return tutor.see(
      { s, me: s.players[0], x, y, crop: 0, seeds: w.seeds, barn: w.shell().barn, covered, waits },
      watch.see(s.players[0].deed, s.players[0].deedAge),
    );
  }
  const does = (deed: Deed) => (s: Snapshot) => void Object.assign(s.players[0], { deed, deedAge: 0 });
  /** Long enough for whatever it waits for. */
  const later = (change?: (s: Snapshot) => void) => {
    let last = see(change);
    for (let i = 0; i < 60; i++) last = see(change);
    return last;
  };
  return { w, me, tutor, see, later, does, learnt };
}

describe('la guía', () => {
  it.each([
    // Alone there is time to spare. Four eat more than twice as fast, and a plant takes the same to grow.
    [1, 20],
    [3, 5],
    [4, 0],
  ])('con %i, quien solo hace lo que dice acaba el primer día sin que la bestia pase hambre', (players, above) => {
    for (const seed of [1, 2, 3, 4]) {
      const w = started(players, seed);
      const all = Array.from({ length: players }, (_, id) => new Follower(id));
      let least = Infinity;
      while (!w.night) {
        const s = seenBy(w);
        all.forEach((one, id) => w.applyInput(id, one.input(w, s)));
        w.step();
        least = Math.min(least, w.food);
      }
      // The work of a farm is shared: with several, each thing is done by somebody.
      const learnt = new Set(all.flatMap((one) => one.learnt));
      expect([...learnt]).toEqual(expect.arrayContaining(['feed', 'plant', 'water', 'nest', 'harvest']));
      expect(least).toBeGreaterThan(above);
    }
  });

  it('dice la tecla del cultivo en este viaje, y no nombra el que se ha quedado en casa', () => {
    const w = started(1);
    const s = seenBy(w);
    s.stock.fill(0);
    s.stock[Crop.Chili] = 2;
    const now: Now = { ...pupilAt(w, s), seeds: [Crop.Corn, Crop.Pumpkin, Crop.Chili] };
    expect(phraseOf(TEACHES.feed.say(now))).toBe('3 · Coge chile para mí');
    expect(TEACHES.feed.at({ ...now, seeds: [Crop.Corn, Crop.Pumpkin] })).toBeNull();
  });

  it('lo que se hace antes de que lo pida cuenta como aprendido', () => {
    const { see, does, learnt } = pupil(but('feed', 'plant'));
    see();
    expect(see()?.name).toBe('feed');
    for (let i = 0; i < 3; i++) {
      see(does(Deed.Plant));
      if (i < 2) see();
    }
    expect(learnt).toEqual([['plant', false]]);
    expect(see()?.name).toBe('feed');
  });

  it('una acción que dura no cuenta dos veces', () => {
    const { see, learnt } = pupil(but('plant'));
    see();
    for (let age = 0; age < 9; age++) see((s) => void Object.assign(s.players[0], { deed: Deed.Plant, deedAge: age }));
    expect(learnt).toEqual([]);
  });

  it('lo aprendido no se repite, y lo que ya sabía este navegador no se dice', () => {
    const { see, does, later, learnt } = pupil(but('feed'));
    see();
    see();
    for (let i = 0; i < 3; i++) {
      expect(learnt).toEqual([]);
      see(does(Deed.Feed));
      if (i < 2) see();
    }
    expect(learnt).toEqual([['feed', true]]);
    expect(later()).toBeNull();
    expect(pupil(new Set(LESSONS)).later()).toBeNull();
  });

  it('un peligro la interrumpe, y vuelve cuando pasa', () => {
    const { w, me, see, later } = pupil(but('feed'));
    see();
    expect(see()?.name).toBe('feed');
    w.spawnEnemy(EnemyKind.Tick, me.mover.x + 30, me.mover.y, true);
    expect(see()).toBeNull();
    w.enemies = w.enemies.filter(({ kind }) => kind !== EnemyKind.Tick);
    // Not at once: whoever has just fought looks around first.
    expect(see()).toBeNull();
    expect(later()?.name).toBe('feed');
  });

  it('calla con la alarma, con las cartas abiertas y con el jugador caído', () => {
    const { w, see, later } = pupil(but('feed'));
    later();
    expect(see()?.name).toBe('feed');
    expect(see(undefined, true)).toBeNull();
    expect(later()?.name).toBe('feed');
    expect(see((s) => void Object.assign(s.players[0], { downed: true }))).toBeNull();
    expect(later()?.name).toBe('feed');
    const loose = w.spawnEnemy(EnemyKind.Corn, -200, 100, true)!;
    const [alarm] = Object.keys(ENEMY_CARDS[EnemyKind.Corn].alarms!);
    expect(see((s) => void Object.assign(s.enemies.get(loose.id)!, { state: alarm }))).toBeNull();
  });

  it('a quien entra a mitad de la partida no le cuenta lo que se hizo antes', () => {
    const { w, see, learnt } = pupil(but('plant'));
    w.tick += 900;
    expect(see((s) => void Object.assign(s.players[0], { deed: Deed.Plant, deedAge: 2 }))).toBeNull();
    expect(see((s) => void Object.assign(s.players[0], { deed: Deed.Plant, deedAge: 3 }))?.name).toBe('plant');
    expect(learnt).toEqual([]);
  });

  it('la planta inquieta va antes que lo del primer día, y se aprende al cosecharla', () => {
    const { w, me, see, does, learnt } = pupil(but('feed', 'restless'));
    see();
    expect(see()?.name).toBe('feed');
    Object.assign(me.mover, { x: PLOTS[2].x, y: PLOTS[2].y + 12 });
    Object.assign(w.plots[2], { crop: 0, stage: Stage.Restless });
    expect(see()).toMatchObject({ name: 'restless', at: PLOTS[2] });
    Object.assign(w.plots[2], { stage: Stage.Empty });
    see(does(Deed.Harvest));
    expect(learnt).toEqual([['restless', true]]);
  });

  it('espera a que se vayan las letras grandes, y no calla por ellas lo que ya estaba diciendo', () => {
    const { w, see } = pupil(new Set());
    see(undefined, false, true);
    expect(see(undefined, false, true)).toBeNull();
    expect(see()).toMatchObject({ name: 'feed' });
    Object.assign(w.plots[2], { crop: 0, stage: Stage.Restless });
    expect(see(undefined, false, true)).toMatchObject({ name: 'feed' });
    expect(see()).toMatchObject({ name: 'restless' });
  });

  it('al caer la noche espera a las letras que la anuncian, que llegan después que la noticia', () => {
    const { w, see, later } = pupil(but('heart'));
    w.spawnEnemy(EnemyKind.Tick, 200, 0);
    expect(later()).toBeNull();
    const night = (s: Snapshot): void => void (s.night = true);
    expect(see(night)).toBeNull();
    expect(later(night)).toMatchObject({ name: 'heart' });
  });

  it('lo que solo hay que saber se da por sabido tras leerlo', () => {
    const { later, learnt } = pupil(but('spent'));
    later();
    later();
    later();
    expect(learnt).toEqual([['spent', true]]);
  });

  it('un peligro no calla lo que trata de él', () => {
    const near = (known: Set<LessonName>, kind: EnemyKind, night: boolean) => {
      const { w, me, later } = pupil(known);
      w.spawnEnemy(kind, me.mover.x + 30, me.mover.y, true);
      return later((s) => void (s.night = night))?.name;
    };
    expect(near(but('shoot', 'feed'), EnemyKind.Tick, false)).toBe('shoot');
    expect(near(but('heart', 'feed'), EnemyKind.Tick, true)).toBe('heart');
    expect(near(but('awakened', 'feed'), EnemyKind.Corn, false)).toBe('awakened');
    expect(near(but('feed'), EnemyKind.Tick, false)).toBeUndefined();
    const { w, me, later } = pupil(but('fallen'));
    w.addPlayer(1);
    w.spawnEnemy(EnemyKind.Tick, me.mover.x + 30, me.mover.y, true);
    const falls = (s: Snapshot): void => void Object.assign(s.players[1], { downed: true });
    expect(later(falls)?.name).toBe('fallen');
  });

  it('con un jefe delante, y con las cartas abiertas, calla también lo urgente', () => {
    const { w, me, see, later } = pupil(but('awakened'));
    w.spawnEnemy(EnemyKind.Corn, me.mover.x + 90, me.mover.y, true);
    expect(later()?.name).toBe('awakened');
    expect(see(undefined, true)).toBeNull();
    expect(see()?.name).toBe('awakened');
    w.spawnEnemy(EnemyKind.NestQueen, -200, 0, true);
    expect(see()).toBeNull();
  });

  it('calla en el pueblo, donde hablan los vecinos, y sigue en el paso', () => {
    const { see, later } = pupil(but('feed'));
    const at = (leg: number) => (s: Snapshot) => void Object.assign(s, { leg });
    expect(later(at(Leg.Pass))?.name).toBe('feed');
    expect(see(at(Leg.Village))).toBeNull();
    // Whoever comes back finds the road first.
    expect(see()).toBeNull();
    expect(later()?.name).toBe('feed');
  });

  it('al perder la conexión, o en otra partida, no deduce nada de lo que había antes', () => {
    const { w, see, does, learnt } = pupil(but('nest'));
    w.tick = 900;
    see();
    see();
    w.tick = 60;
    expect(see(does(Deed.Use))).toBeNull();
    expect(learnt).toEqual([]);
    expect(see((s) => void (s.phase = Phase.Lobby))).toBeNull();
  });

  it('lo que calló un peligro no se lo lleva la partida siguiente, que empieza a contar de cero', () => {
    const { w, me, see, later } = pupil(but('feed'));
    w.spawnEnemy(EnemyKind.Tick, me.mover.x + 30, me.mover.y);
    expect(later()).toBeNull();
    w.enemies = w.enemies.filter(({ kind }) => kind !== EnemyKind.Tick);
    w.tick = 0;
    see();
    expect(see()?.name).toBe('feed');
  });

  it('empezar la guía otra vez olvida también lo que estaba a medias', () => {
    const { tutor, see, later, does } = pupil(but('feed'));
    later();
    see(does(Deed.Feed));
    expect(see()?.done).toBe(1);
    tutor.forget();
    expect(see()?.done).toBe(0);
  });

  it('lo que se dice para saberlo sigue ahí el tiempo de leerlo', () => {
    const { see, learnt } = pupil(but('spent'));
    see();
    for (let i = 0; i < 110; i++) see();
    expect(learnt).toEqual([]);
    for (let i = 0; i < 20; i++) see();
    expect(learnt).toEqual([['spent', true]]);
  });

  it('si algo corta lo que se estaba leyendo, vuelve a contar desde el principio', () => {
    const { see, later, learnt } = pupil(but('spent'));
    see();
    for (let i = 0; i < 100; i++) see();
    see(undefined, true);
    later();
    for (let i = 0; i < 40; i++) see();
    expect(learnt).toEqual([]);
  });

  it('entre dos noticias sigue diciendo lo mismo', () => {
    const w = started(1),
      tutor = new Tutor(new Set());
    const now = (s: Snapshot) => pupilAt(w, s);
    tutor.see(now(seenBy(w)), Deed.None);
    w.tick++;
    const last = now(seenBy(w));
    const asked = tutor.see(last, Deed.None);
    expect(asked).not.toBeNull();
    expect(tutor.see(last, Deed.None)).toBe(asked);
  });

  it('nota cada cosa cuando empieza, y otra vez si se repite', () => {
    const watch = new Watch();
    // What was already being done when it first looks.
    expect(watch.see(Deed.Plant, 3)).toBe(Deed.None);
    expect(watch.see(Deed.Plant, 4)).toBe(Deed.None);
    expect(watch.see(Deed.Plant, 0)).toBe(Deed.Plant);
    expect(watch.see(Deed.Water, 5)).toBe(Deed.Water);
    expect(watch.see(Deed.None, 0)).toBe(Deed.None);
    expect(watch.see(Deed.Water, 1)).toBe(Deed.Water);
  });

  it('todas las lecciones tienen su turno', () => {
    expect([...ORDER].toSorted()).toEqual([...LESSONS].toSorted());
  });

  it('ninguna frase pasa de ocho palabras, con su tecla', () => {
    const { w } = pupil(new Set());
    const phrases = new Set<string>();
    for (let crop = 0; crop < CROP_COUNT; crop++)
      for (let left = 0; left < CROP_COUNT; left++)
        for (const x of [0, MOUTH.x]) {
          w.stock.fill(0);
          w.stock[left] = 3;
          const s = seenBy(w);
          const now: Now = {
            s,
            me: s.players[0],
            x,
            y: 0,
            crop,
            seeds: w.seeds,
            barn: 10,
            covered: false,
            waits: false,
            kept: null,
            knows: () => false,
          };
          for (const [name, { say }] of Object.entries(TEACHES))
            if (name !== 'nest' || left !== 0) phrases.add(phraseOf(say(now)));
          w.stock.fill(0);
          phrases.add(phraseOf(TEACHES.hungry.say({ ...now, s: seenBy(w) })));
        }
    expect(phrases.size).toBeGreaterThan(18);
    for (const phrase of phrases) {
      const words = phrase.split(/[\s·]+/).filter(Boolean);
      expect({ phrase, isShort: words.length <= 8 }).toEqual({ phrase, isShort: true });
      expect(phrase).not.toMatch(/undefined|%/);
    }
  });
});

describe('lo que recuerda el navegador', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    });
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('quien empieza no sabe nada, y pide la guía', () => {
    expect([...learnt()]).toEqual([]);
    expect(['guide', 'map'].filter(isOfUse)).toEqual(['guide', 'map']);
  });

  it('lo aprendido sigue otro día, y con todo aprendido la guía ni se descarga', () => {
    learn(new Set(['feed', 'plant']));
    expect([...learnt()].toSorted()).toEqual(['feed', 'plant']);
    expect(lacks()).toBe(true);
    learn(new Set(LESSONS));
    expect(learnt().size).toBe(LESSONS.length);
    expect(['guide', 'map'].filter(isOfUse)).toEqual(['map']);
  });

  it('desde la pausa se quita entera o se empieza otra vez', () => {
    learn(new Set(['feed']));
    settle(true);
    expect([lacks(), learnt().size]).toEqual([false, LESSONS.length]);
    settle(false);
    expect([lacks(), learnt().size]).toEqual([true, 0]);
  });
});
