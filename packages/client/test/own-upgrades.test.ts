import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Btn,
  CROPS,
  Crop,
  Ev,
  MOUTH,
  Stage,
  Upgrade,
  runState,
  type GameEvent,
  type Player,
  type UpgradeId,
  type World,
} from '@ce/shared';
import type { Act } from '../src/entities/card.ts';
import { cardOf } from '../src/entities/events.ts';
import type { OwnDeeds } from '../src/own.ts';
import { ROUND, press, standing, type Far } from './far-away.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {}, silence() {}, setScene() {}, listenFrom() {}, prepare() {} }));
beforeEach(() => void vi.stubGlobal('document', { hidden: false }));

const eventCard = (type: GameEvent['type'], a: number): Act => cardOf({ type, x: 0, y: 0, a, target: 0 });
const dry = (w: World): void => void Object.assign(w.plots[0], { stage: Stage.Dry, crop: Crop.Chili });
const hungry = (_: World, { mover }: Player): void => void Object.assign(mover, { x: MOUTH.x, y: MOUTH.y });

describe('con las mejoras de la granja', () => {
  const { GoodHand, Patience, BigRation } = Upgrade;
  const restless = (w: World): void =>
    void Object.assign(w.plots[0], { stage: Stage.Restless, crop: Crop.Chili, patience: 1 });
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

  it.each<[string, UpgradeId, (w: World, p: Player) => void, Act[], Act]>([
    [
      'buena mano',
      GoodHand,
      restless,
      [eventCard(Ev.Harvest, Crop.Chili), eventCard(Ev.Bounty, Crop.Chili)],
      eventCard(Ev.Harvest, Crop.Chili),
    ],
    [
      'ración generosa',
      BigRation,
      hungry,
      [eventCard(Ev.Feed, Crop.Corn), eventCard(Ev.Feast, Crop.Corn)],
      eventCard(Ev.Feed, Crop.Corn),
    ],
  ])('%s se ve al pulsar, una vez, y solo en quien la tiene', (_, upgrade, prepare, better, usual) => {
    const mine = having(upgrade, prepare);
    press(mine, Btn.Interact);
    expect(mine.shown).toEqual(better);
    mine.pass(ROUND);
    expect([mine.shown, mine.undone]).toEqual([better, []]);
    const theirs = having(upgrade, prepare, false);
    press(theirs, Btn.Interact);
    theirs.pass(ROUND);
    expect([theirs.shown, theirs.undone]).toEqual([[usual], []]);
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
});
