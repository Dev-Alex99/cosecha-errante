import { expect, it } from 'vitest';
import {
  Crop,
  Deed,
  MOUTH,
  Phase,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type Player,
  storeOf,
} from '@ce/shared';
import { Feeding } from '../src/feeding.ts';

const FAR = { x: 0, y: 0 };

/** Two players: `me` comes and goes, and `other` feeds the beast. Between two moments, only the clock goes on. */
function table() {
  const w = new World(1);
  w.addPlayer(0);
  w.addPlayer(1);
  w.start();
  const [me, other] = [...w.players.values()];
  const feeding = new Feeding();
  const ripe = (): void => void Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Corn, t: 1 });
  ripe();
  w.stock = storeOf(5, 0, 0);
  const see = (crop: number = Crop.Corn): number | null => {
    w.tick += 2;
    return feeding.see(decodeSnapshot(encodeSnapshot(w)), 0, crop);
  };
  const go = (p: Player, to: { x: number; y: number }): void => void Object.assign(p.mover, { x: to.x, y: to.y });
  const feed = (p: Player): void => w.begin(p, Deed.Feed, Crop.Corn);
  /** Somebody already feeds it, and this player comes. */
  const meet = (crop?: number, to: { x: number; y: number } = MOUTH): number | null => {
    go(me, FAR);
    see();
    feed(other);
    see();
    go(me, to);
    return see(crop);
  };
  /** They leave, and all of that is long ago. */
  const later = (): void => {
    go(me, FAR);
    see();
    w.tick += sec(61);
  };
  return { w, me, other, feeding, see, go, feed, meet, later };
}

it('tells whoever comes to the mouth with food who already feeds the beast', () => {
  expect(table().meet()).toBe(1);
  // As close to its head as anybody can get.
  expect(table().meet(undefined, { x: 288, y: 25 })).toBe(1);
});

it('says nothing to whoever was there first, nor when nobody else feeds it', () => {
  const { me, other, see, go, feed } = table();
  go(me, MOUTH);
  expect(see()).toBeNull();
  feed(me);
  expect(see()).toBeNull();
  feed(other);
  expect([see(), see()]).toEqual([null, null]);
});

it('forgets whoever has stopped feeding it, has left or is another time there', () => {
  const { w, me, other, see, go, feed } = table();
  feed(other);
  see();
  w.tick += sec(5) + 2;
  go(me, MOUTH);
  expect(see()).toBeNull();
  // They begin again, now after this player.
  feed(other);
  expect(see()).toBeNull();
  const gone = table();
  gone.feed(gone.other);
  gone.see();
  gone.other.absent = true;
  gone.go(gone.me, MOUTH);
  expect(gone.see()).toBeNull();
});

it('knows that they go on, however long they have been feeding it', () => {
  const { w, me, other, see, go, feed } = table();
  for (let i = 0; i < 5; i++) {
    feed(other);
    see();
    w.tick += sec(3);
  }
  go(me, MOUTH);
  expect(see()).toBe(1);
});

it('does not take whoever plays for somebody else, if they go away and come back', () => {
  const { me, see, go, feed } = table();
  go(me, MOUTH);
  see();
  feed(me);
  see();
  go(me, FAR);
  see();
  go(me, MOUTH);
  expect(see()).toBeNull();
});

it('while it waits for room, whoever goes on feeding it was still there first', () => {
  const { w, other, see, feed, meet } = table();
  meet();
  for (let i = 0; i < 2; i++) {
    w.tick += sec(3);
    feed(other);
    expect(see()).toBe(1);
  }
  w.tick += sec(3);
  expect(see()).toBe(1);
  w.tick += sec(3);
  expect(see()).toBeNull();
});

it('says it only if there is work in the garden, food in the hand and no hunger', () => {
  const nothing = table();
  for (const plot of nothing.w.plots) Object.assign(plot, { stage: Stage.Growing, t: 1 });
  expect(nothing.meet()).toBeNull();
  expect(table().meet(Crop.Chili)).toBeNull();
  const hungry = table();
  hungry.w.food = 0;
  expect(hungry.meet()).toBeNull();
  const fallen = table();
  fallen.me.downed = true;
  expect(fallen.meet()).toBeNull();
  const over = table();
  over.w.phase = Phase.Lost;
  expect(over.meet()).toBeNull();
});

it('goes on trying until there is room to say it', () => {
  const { w, feeding, see, meet } = table();
  expect([meet(), see()]).toEqual([1, 1]);
  feeding.said(w.tick);
  expect(see()).toBeNull();
});

it('is not said again to whoever leaves it to the other', () => {
  const { w, feeding, meet, later } = table();
  expect(meet()).toBe(1);
  feeding.said(w.tick);
  later();
  expect(meet()).toBeNull();
});

it('knows that they leave it to the other, even if they had fed it before being told', () => {
  const { w, me, feeding, feed, meet, later } = table();
  feed(me);
  expect(meet()).toBe(1);
  feeding.said(w.tick);
  later();
  expect(meet()).toBeNull();
});

it('is said three times to whoever feeds it all the same, with a minute between them', () => {
  const { w, me, feeding, see, feed, meet, later } = table();
  const insist = (): number | null => {
    const who = meet();
    if (who !== null) feeding.said(w.tick);
    w.tick += 2;
    feed(me);
    see();
    return who;
  };
  expect([insist(), insist()]).toEqual([1, null]);
  for (const says of [1, 1, null]) {
    later();
    expect(insist()).toBe(says);
  }
});
