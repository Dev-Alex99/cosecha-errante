import { describe, expect, it } from 'vitest';
import {
  ARENA_RX,
  Btn,
  Crop,
  Leg,
  MAX_PLAYERS,
  MOUTH,
  PLOTS,
  WAY,
  World,
  choreAt,
  isAtMouth,
  type PlayerInput,
} from '../src/index.ts';

const RIGHT: PlayerInput = { seq: 1, mx: 127, my: 0, ax: 400, ay: 0, buttons: 0, crop: Crop.Corn };

describe('el alcance de la boca', () => {
  it.each(Array.from({ length: MAX_PLAYERS }, (_, id) => id))(
    'el jugador %i, que anda recto hacia la bestia desde donde nace, acaba donde puede darle de comer',
    (id) => {
      const w = new World(3);
      for (let one = 0; one < MAX_PLAYERS; one++) w.addPlayer(one);
      w.start();
      w.stock.fill(2);
      const { mover } = w.players.get(id)!;
      let before = -Infinity,
        isThere = false;
      while (mover.x - before > 0.5) {
        before = mover.x;
        w.applyInput(id, RIGHT);
        // Once within its reach, no step towards it leaves it.
        expect(isAtMouth(mover.x, mover.y) || !isThere).toBe(true);
        isThere ||= isAtMouth(mover.x, mover.y);
      }
      expect(mover.x).toBeGreaterThan(MOUTH.x + 20);
      const { food } = w;
      w.applyInput(id, { ...RIGHT, buttons: Btn.Interact });
      w.step();
      expect(w.food).toBeGreaterThan(food);
    },
  );

  it('hacia la granja llega hasta donde llegaba, y no toca ningún bancal', () => {
    const { x, y, r } = MOUTH;
    for (const [dx, dy] of [
      [-1, 0],
      [-0.6, 0.8],
      [-0.6, -0.8],
      [0, 1],
      [0, -1],
    ]) {
      expect(isAtMouth(x + dx * (r - 0.1), y + dy * (r - 0.1))).toBe(true);
      expect(isAtMouth(x + dx * (r + 0.1), y + dy * (r + 0.1))).toBe(false);
    }
    for (const plot of PLOTS) expect(isAtMouth(plot.x, plot.y)).toBe(false);
  });

  it('se acaba en el borde del caparazón: en el camino al pueblo no se le da de comer', () => {
    const w = new World(3);
    w.addPlayer(0);
    w.start();
    w.stock.fill(2);
    w.leg = Leg.Village;
    const chore = (x: number) => choreAt(w, w.village, x, WAY.from.y - 24, Crop.Corn);
    expect(chore(ARENA_RX - 5)).not.toBeNull();
    expect(chore(ARENA_RX + 1)).toBeNull();
  });
});
