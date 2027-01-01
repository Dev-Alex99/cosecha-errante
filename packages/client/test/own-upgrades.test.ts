import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BARROW,
  Guest,
  Leg,
  WAY,
  sec,
  type Mover,
  type PlayerInput,
  type Snapshot,
  BEAST,
  Btn,
  CROPS,
  Crop,
  Deed,
  Ev,
  MOUTH,
  PLOTS,
  Stage,
  Upgrade,
  WILD,
  World,
  computeStats,
  decodeSnapshot,
  encodeSnapshot,
  runState,
  type CropKind,
  type GameEvent,
  type Player,
  type UpgradeId,
  createMover,
} from '@ce/shared';
import type { Act } from '../src/entities/card.ts';
import { cardOf } from '../src/entities/events.ts';
import { TILL_BITE, TOSS } from '../src/entities/toss.ts';
import { SAVED } from '../src/entities/waking.ts';
import { OwnDeeds } from '../src/own.ts';
import { ROUND, press, standing, type Far } from './far-away.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {}, silence() {}, setScene() {}, listenFrom() {}, prepare() {} }));
beforeEach(() => void vi.stubGlobal('document', { hidden: false }));

const eventCard = (type: GameEvent['type'], a: number): Act => cardOf({ type, x: 0, y: 0, a, target: 0 });
const dry = (w: World): void => void Object.assign(w.plots[0], { stage: Stage.Dry, crop: Crop.Chili });
const hungry = (_: World, { mover }: Player): void => void Object.assign(mover, { x: MOUTH.x, y: MOUTH.y });

describe('con las mejoras de la granja', () => {
  const { GoodHand, Patience, BigRation, Seasoning, WildSeed } = Upgrade;
  const wild = (w: World): void => (restless(w), void (w.plots[0].wild = true));
  const restless = (w: World): void =>
    void Object.assign(w.plots[0], {
      stage: Stage.Restless,
      crop: Crop.Chili,
      patience: 1,
      compost: false,
      wild: false,
      frozen: false,
    });
  /** Whoever plays has that one, or it is the other player who does. */
  function having(upgrade: UpgradeId, prepare: (w: World, p: Player) => void, mine = true): Far {
    const far = standing(prepare, 1);
    far.world.players.get(mine ? 0 : 1)!.upgrades = [upgrade];
    far.game.updateRun(runState(far.world, 0));
    far.world.stock.fill(1);
    far.pass(ROUND);
    far.drawn.length = 0;
    return far;
  }

  it.each<[string, UpgradeId, (w: World, p: Player) => void, Act[], Act[]]>([
    [
      'buena mano',
      GoodHand,
      restless,
      [eventCard(Ev.Harvest, Crop.Chili), eventCard(Ev.Bounty, Crop.Chili)],
      [eventCard(Ev.Harvest, Crop.Chili)],
    ],
    [
      'ración generosa',
      BigRation,
      hungry,
      [eventCard(Ev.Feed, Crop.Corn), eventCard(Ev.Feast, Crop.Corn)],
      [eventCard(Ev.Feed, Crop.Corn)],
    ],
  ])('%s se ve al pulsar, una vez, y solo en quien la tiene', (_, upgrade, prepare, better, usual) => {
    const mine = having(upgrade, prepare);
    // That the plant was saved is not of the upgrade, and waits for the server.
    const shown = ({ shown }: Far): Act[] => shown.filter((act) => act !== SAVED);
    press(mine, Btn.Interact);
    expect(mine.shown).toEqual(better);
    mine.pass(ROUND);
    expect([shown(mine), mine.undone]).toEqual([better, []]);
    const theirs = having(upgrade, prepare, false);
    press(theirs, Btn.Interact);
    theirs.pass(ROUND);
    expect([shown(theirs), theirs.undone]).toEqual([usual, []]);
  });

  it('la cosecha de quien tiene buena mano llega entera al almacén antes que la respuesta', () => {
    for (const [upgrade, times] of [
      [GoodHand, 3],
      [Patience, 2],
    ] as const) {
      const far = having(upgrade, restless);
      const farm = (): number => (far.game as unknown as { own: OwnDeeds }).own.farm?.stock[Crop.Chili] ?? 0;
      press(far, Btn.Interact);
      expect(farm()).toBe(1 + CROPS[Crop.Chili].yield * times);
      far.pass(ROUND);
      expect(far.world.stock[Crop.Chili]).toBe(1 + CROPS[Crop.Chili].yield * times);
    }
  });

  it('lo que riega quien tiene paciencia lleva su cesta desde que pulsa, y no la pierde ni la gana al contestar', () => {
    const baskets = (mine: boolean): Set<boolean> => {
      const far = having(Patience, dry, mine);
      press(far, Btn.Interact);
      far.pass(ROUND);
      return new Set(far.drawn.filter(({ plots }) => plots[0].stage === Stage.Growing).map((f) => f.plots[0].patient));
    };
    expect([baskets(true), baskets(false)]).toEqual([new Set([true]), new Set([false])]);
  });

  it('lo que riega quien tiene semilla brava lleva su zarza desde que pulsa, y no la pierde ni la gana al contestar', () => {
    const brambles = (mine: boolean): Set<boolean> => {
      const far = having(WildSeed, dry, mine);
      press(far, Btn.Interact);
      far.pass(ROUND);
      return new Set(far.drawn.filter(({ plots }) => plots[0].stage === Stage.Growing).map((f) => f.plots[0].wild));
    };
    expect([brambles(true), brambles(false)]).toEqual([new Set([true]), new Set([false])]);
  });

  it('lo que planta quien tiene semilla brava no lleva zarza hasta que alguien la riega', () => {
    const far = having(WildSeed, (w) => void Object.assign(w.plots[0], { stage: Stage.Empty, wild: false }));
    press(far, Btn.Interact);
    far.pass(ROUND);
    const planted = far.drawn.filter(({ plots }) => plots[0].stage === Stage.Dry);
    expect(planted.length).toBeGreaterThan(0);
    expect(planted.some(({ plots }) => plots[0].wild)).toBe(false);
  });

  it('lo que da quien sazona lleva su especia desde que pulsa si le hace algo más que alimentarla, y si no, no', () => {
    const seasoned = (crop: CropKind, mine = true): Act[] => {
      const far = having(Seasoning, hungry, mine);
      far.hands.crop = crop;
      press(far, Btn.Interact);
      far.pass(ROUND);
      expect(far.undone).toEqual([]);
      return far.shown;
    };
    const spice = eventCard(Ev.Spice, Crop.Chili);
    expect(seasoned(Crop.Chili)).toEqual([eventCard(Ev.Feed, Crop.Chili), spice]);
    expect(seasoned(Crop.Corn)).toEqual([eventCard(Ev.Feed, Crop.Corn)]);
    expect(seasoned(Crop.Chili, false)).toEqual([eventCard(Ev.Feed, Crop.Chili)]);
  });

  it('un bancal que sale entero se oye como tal', () => {
    expect(eventCard(Ev.Haul, 2)).toMatchObject({ sound: 'barrow' });
  });

  it('lo que se sazona y se lanza desde lejos se saborea al llegar a la boca, lo lance quien lo lance, y si se pierde, no', () => {
    const afar = (w: World): void => {
      for (const p of w.players.values()) {
        p.guest = Guest.Muleteer;
        Object.assign(p.mover, { x: MOUTH.x - 50, y: MOUTH.y + 92 });
      }
    };
    for (const mine of [true, false]) {
      const far = having(Seasoning, afar, mine),
        throws = (crop: CropKind): void => {
          far.shown.length = 0;
          far.hands.crop = crop;
          if (mine) press(far, Btn.Interact);
          else far.host.input(1, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });
          while (far.shown.length === 0) far.pass(1);
        };
      // Of somebody else, their gesture is there too.
      const seen = (): Act[] => far.shown.filter((act) => !('gesture' in act));
      throws(Crop.Chili);
      far.pass(TILL_BITE - 2);
      expect(seen()).toEqual([TOSS]);
      far.pass(ROUND);
      expect(seen().map((act) => act.savours)).toEqual([undefined, undefined, true]);
      const { clip } = seen()[2];
      expect(typeof clip === 'function' && clip(Crop.Chili)).toBe('savour.chiliThrown');
      if (!mine) continue;
      // It does not fit, and there is nothing to heal.
      Object.assign(far.world, { food: BEAST.foodMax, beastHp: BEAST.hp });
      far.world.stock.fill(1);
      // It is also pleased to be content.
      far.pass(2 * ROUND);
      throws(Crop.Pumpkin);
      far.pass(ROUND);
      expect(far.shown.map((act) => act.beast)).toEqual([undefined, 'refuse']);
    }
  });

  it('lo bravo da más a quien lo arranque, la regara quien la regara, y se ve al pulsar', () => {
    const far = having(Patience, wild);
    press(far, Btn.Interact);
    expect(far.shown).toEqual([eventCard(Ev.Harvest, Crop.Chili), eventCard(Ev.Bounty, Crop.Chili)]);
    far.pass(ROUND);
    expect(far.undone).toEqual([]);
    expect(far.world.stock[Crop.Chili]).toBe(1 + CROPS[Crop.Chili].yield * 2 + WILD.more);
  });

  it('lo que cosecha quien tiene paciencia no deja una cesta en la tierra', () => {
    const far = having(Patience, restless);
    press(far, Btn.Interact);
    far.pass(ROUND);
    const empty = far.drawn.filter(({ plots }) => plots[0].stage === Stage.Empty);
    expect(empty.length).toBeGreaterThan(0);
    expect(empty.some(({ plots }) => plots[0].patient)).toBe(false);
  });

  it('si el servidor no dio de más, no se pierde lo que hizo otro en ese momento', () => {
    const w = new World(1),
      own = new OwnDeeds(),
      { x, y } = PLOTS[0];
    w.addPlayer(0);
    w.start();
    restless(w);
    own.stats = computeStats([GoodHand]);
    const [harvest, bounty] = own.interact(1, createMover(x, y), Crop.Chili, decodeSnapshot(encodeSnapshot(w)));
    expect([harvest.type, bounty.type]).toEqual([Ev.Harvest, Ev.Bounty]);
    const news = decodeSnapshot(encodeSnapshot(w));
    const another: GameEvent = { type: Ev.Plant, x: PLOTS[5].x, y: PLOTS[5].y, a: Crop.Corn, target: 0 };
    Object.assign(news, { ack: 1, tick: 9, events: [harvest, another] });
    Object.assign(news.players[0], { deed: Deed.Harvest, deedCrop: Crop.Chili, deedAge: 0 });
    expect(own.settle(news, news.players[0])).toEqual([]);
    expect(news.events).toEqual([another]);
  });
});

describe('lo que se repite sobre cada noticia', () => {
  const input = (seq: number): PlayerInput => ({ seq, mx: 127, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 });
  const news = (prepare: (w: World) => void): Snapshot => {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    prepare(w);
    return decodeSnapshot(encodeSnapshot(w));
  };
  const beside = (): Mover => createMover(PLOTS[0].x, PLOTS[0].y + 10);

  it('la carretilla solo pesa desde donde se pulsó', () => {
    const own = new OwnDeeds(),
      s = news((w) => void Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Corn }));
    own.stats = computeStats([Upgrade.Barrow]);
    own.interact(2, beside(), Crop.Corn, s);
    const loads = [1, 2, 3].map((last) => {
      const m = beside();
      own.replay(m, [1, 2, 3].slice(0, last).map(input), s);
      return m.loadT;
    });
    expect(loads).toEqual([0, BARROW.ticks, BARROW.ticks - 1]);
  });

  it('y también si en la misma pulsación se lanza algo', () => {
    const own = new OwnDeeds(),
      s = news((w) => void Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Corn }));
    own.stats = computeStats([Upgrade.Barrow]);
    own.begin(s, 1, Deed.Use, Crop.Corn);
    own.interact(1, beside(), Crop.Corn, s);
    const m = beside();
    own.replay(m, [input(1)], s);
    expect(m.loadT).toBe(BARROW.ticks);
  });

  it('quien come algo que hace correr corre desde donde lo comió, también cargado', () => {
    const own = new OwnDeeds(),
      s = news((w) => w.stock.fill(5)),
      far = (): Mover => Object.assign(createMover(0, 60), { loadT: 40 });
    own.stats = computeStats([Upgrade.Barrow], Guest.Glutton);
    own.tick(Btn.Interact);
    expect(own.interact(2, far(), Crop.Chili, s, { hp: 50, guarded: false })).toEqual([]);
    expect([own.ate(1), own.ate(2)]).toEqual([false, true]);
    const runs = [1, 2, 3].map((last) => {
      const m = far();
      own.replay(m, [1, 2, 3].slice(0, last).map(input), s);
      return [m.run, m.loadT];
    });
    const { runs: lasts } = CROPS[Crop.Chili].eaten;
    expect(runs).toEqual([
      [0, 39],
      [lasts, 38],
      [lasts! - 1, 37],
    ]);
  });

  it('en el pueblo se anda por la pasarela, y fuera de él, no', () => {
    const walked = (leg: Leg): number => {
      const m = createMover((WAY.from.x + WAY.to.x) / 2, (WAY.from.y + WAY.to.y) / 2),
        { x } = m;
      new OwnDeeds().replay(
        m,
        [input(1)],
        Object.assign(
          news(() => {}),
          { leg },
        ),
      );
      return m.x - x;
    };
    expect(walked(Leg.Village)).toBeGreaterThan(0);
    expect(walked(Leg.Road)).toBeLessThan(0);
  });

  it('lo que sale de debajo del hielo sigue por donde iba', () => {
    const own = new OwnDeeds(),
      s = news(
        (w) => void Object.assign(w.plots[0], { stage: Stage.Growing, crop: Crop.Pumpkin, t: sec(4), frozen: true }),
      );
    expect(s.plots[0].progress).toBeGreaterThan(0);
    own.interact(1, beside(), Crop.Corn, s);
    expect(own.farm!.plots[0]).toMatchObject({ frozen: false, progress: s.plots[0].progress });
  });
});
