import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { INK, RAMPS } from '../art/palette.ts';
import { canvas, radial } from '../art/paint.ts';
import { Growth, dice, type Tones } from '../growth/brush.ts';
import { still } from '../growth/living.ts';
import { GOLD, PINK } from '../growth/pieces.ts';
import { addSprite, type Scene } from '../render/layers.ts';
import type { Place } from './lessons.ts';

// A root of the beast comes out at the feet of whoever plays and goes to what it asks for, with light running inside.
// It flowers behind them as they follow it, and where it ends there is a ring of flowers. When it is no longer needed it
// goes back into the ground, from the farthest part on.

/** Between two pieces, how many there can be, and how far from whoever plays there is none. In units. */
const STEP = 6,
  PIECES = 92,
  NEAR_ME = 13;
/** Whoever is this far from it is no longer following it, and what has moved this much needs another. In units. */
const ASTRAY = 46,
  MOVED = 8;
/** Units of it that come out or go back in a second, and parts of a piece that grow in one. */
const SPROUTS = 460,
  GATHERS = 620,
  GROWS = 7;
/** Between two lights, and what they run in a second. In units. */
const WAVE = 66,
  RUNS = 105,
  LIGHTS = Math.ceil((PIECES * STEP) / WAVE) + 1;
/** One piece of each so many has a leaf, and one a flower for whoever goes by. Seconds that it stays open. */
const LEAFY = 3,
  FLOWERY = 4,
  STAYS = 1.6;
const FLOWERS = 8;
/** A step lighter than the grass where they come out. */
const FRESH: Tones = RAMPS.leaf.slice(1);

const TURNS = 24,
  /** Of the pieces of the root, as they grow, and of its leaves. */
  THICK = [0.8, 1.6, 2.3] as const,
  SIZES = [4, 6, 8] as const,
  OPEN = [1.4, 2.4, 3.2, 4] as const,
  /** The side of the place of each picture. */
  CELL = 21;
const { root, corn, linen } = RAMPS;
const VEIN = [corn[4], corn[3], corn[1]] as const;

const ROWS = 2 * THICK.length + VEIN.length + SIZES.length + 2;

/** Everything small in one picture, so that the graphics card is given all of it at once. */
function paintPieces() {
  const [sheet, g] = canvas(CELL * TURNS, CELL * ROWS);
  const middle = (CELL - 1) / 2;
  const row = (at: number, count: number, paint: (on: Growth, i: number, angle: number) => void): void => {
    for (let i = 0; i < count; i++) {
      const on = new Growth(CELL, CELL);
      paint(on, i, (i / TURNS) * 2 * Math.PI);
      g.drawImage(still(on), i * CELL, at * CELL);
    }
  };
  /** As long as what there is between two of them, and somewhat more. */
  const along = (on: Growth, angle: number, r: number, color: string, off = 0): void => {
    for (let far = -STEP / 2 - 0.5; far <= STEP / 2 + 0.5; far += 0.5)
      on.disc(middle + Math.cos(angle) * far - off, middle + Math.sin(angle) * far - off * 1.2, r, color);
  };
  THICK.forEach((r, i) => {
    row(i, TURNS, (on, _, angle) => along(on, angle, r + 1, INK));
    row(THICK.length + i, TURNS, (on, _, angle) => {
      along(on, angle, r, root[1]);
      along(on, angle, r * 0.6, root[2], r * 0.3);
    });
  });
  const veins = 2 * THICK.length,
    leaves = veins + VEIN.length,
    flowers = leaves + SIZES.length;
  VEIN.forEach((color, i) => row(veins + i, TURNS, (on, _, angle) => along(on, angle, i === 0 ? 0.9 : 0.5, color)));
  SIZES.forEach((long, i) => row(leaves + i, TURNS, (on, _, angle) => on.leaf(middle, middle, angle, long, FRESH)));
  [GOLD, PINK].forEach((tones, i) =>
    row(flowers + i, OPEN.length, (on, size) =>
      on.flower(middle, middle, OPEN[size], { petals: 5, tones, heart: i === 0 ? linen[4] : corn[3] }),
    ),
  );
  const { source } = Texture.from(sheet);
  source.scaleMode = 'nearest';
  const cut = (first: number, rows: number, columns: number): Texture[][] =>
    Array.from({ length: rows }, (_, y) =>
      Array.from(
        { length: columns },
        (__, x) => new Texture({ source, frame: new Rectangle(x * CELL, (first + y) * CELL, CELL, CELL) }),
      ),
    );
  return {
    edges: cut(0, THICK.length, TURNS),
    bark: cut(THICK.length, THICK.length, TURNS),
    veins: cut(veins, VEIN.length, TURNS),
    leaves: cut(leaves, SIZES.length, TURNS),
    flowers: cut(flowers, 2, OPEN.length),
  };
}

interface Piece {
  edge: Sprite;
  bark: Sprite;
  vein: Sprite;
  leaf: Sprite | null;
  flower: Sprite | null;
  x: number;
  y: number;
  /** Which way it goes, and its leaf. */
  turn: number;
  leans: number;
  /** How much of it is out, from 0 to 1, and seconds that its flower has left. */
  out: number;
  open: number;
}

const hide = (sprite: Sprite | null): void => {
  if (sprite?.visible) sprite.visible = false;
};
const turnOf = (angle: number): number => ((Math.round((angle / (2 * Math.PI)) * TURNS) % TURNS) + TURNS) % TURNS;

export class Trail {
  private readonly scene: Scene;
  private readonly images = paintPieces();
  private readonly pieces: Piece[];
  private readonly lights: Sprite[];
  private readonly ring: Sprite[];
  private readonly glow: Sprite;
  /** Of the root that there is: how many pieces, how far it has come out from whoever plays, and up to which one it is. */
  private many = 0;
  private run = 0;
  private upTo = 0;
  /** It goes back into the ground, and how much of it is left. */
  private goes = true;
  private left = 0;
  /** What it was planted for. */
  private toX = 0;
  private toY = 0;
  /** How open the ring is. */
  private open = 0;
  private wide = 0;
  /** Where the ring is. */
  private x = 0;
  private y = 0;
  constructor(scene: Scene) {
    this.scene = scene;
    const { soil, emit, halos } = scene.layers;
    // The night darkens the root, and not its light.
    const [edges, barks, tops] = [new Container(), new Container(), new Container()];
    soil.addChild(edges, barks, tops);
    const one = (parent: Container): Sprite => {
      const sprite = addSprite(parent, Texture.EMPTY);
      sprite.visible = false;
      return sprite;
    };
    const shine = Texture.from(
      radial(64, [
        [0, `${corn[3]}c0`],
        [0.4, `${corn[2]}50`],
        [1, `${corn[2]}00`],
      ]),
    );
    this.glow = one(emit);
    this.glow.texture = shine;
    this.pieces = Array.from({ length: PIECES }, (_, i) => ({
      edge: one(edges),
      bark: one(barks),
      vein: one(emit),
      leaf: i % LEAFY === 1 ? one(tops) : null,
      flower: i % FLOWERY === 0 ? one(emit) : null,
      x: 0,
      y: 0,
      turn: 0,
      leans: 0,
      out: 0,
      open: 0,
    }));
    this.lights = Array.from({ length: LIGHTS }, () => {
      const light = one(halos);
      light.texture = shine;
      return light;
    });
    this.ring = Array.from({ length: FLOWERS }, () => one(emit));
  }

  /** From there to `goal`, whose mark is that wide. Null: it goes back into the ground. `rooted`: with its root. */
  draw(dt: number, x: number, y: number, goal: Place | null, wide: number, rooted: boolean): void {
    if (goal) {
      const moved = Math.hypot(goal.x - this.x, goal.y - this.y);
      // What moves takes its ring along.
      if (this.open === 0 || moved < 12) [this.x, this.y, this.wide] = [goal.x, goal.y, wide];
      else this.open = Math.max(0, this.open - dt * GROWS);
    }
    this.follow(dt, x, y, rooted ? goal : null, wide);
    const isThere = goal !== null && this.x === goal.x && this.y === goal.y;
    if (isThere && (!rooted || (!this.goes && this.run >= (this.many - 1) * STEP)))
      this.open = Math.min(1, this.open + dt * 3);
    else if (!goal) this.open = Math.max(0, this.open - dt * 3);
    this.drawRoot(dt);
    this.drawLights();
    this.drawRing();
  }

  /** The same root lasts for as long as it is followed: what is planted does not move. */
  private follow(dt: number, x: number, y: number, goal: Place | null, wide: number): void {
    const { pieces } = this;
    // Of what is left of it, and its ring, how far it is, and by which of all its pieces they are.
    let left = Math.hypot(this.toX - x, this.toY - y) - wide,
      near = Infinity,
      closest = 0;
    for (let i = 0; i < this.many; i++) {
      const d = Math.hypot(pieces[i].x - x, pieces[i].y - y);
      if (d < near) [near, closest] = [d, i];
      if (i <= this.upTo) left = Math.min(left, d);
    }
    if (!goal || Math.hypot(goal.x - this.toX, goal.y - this.toY) > MOVED || left > ASTRAY) this.goes = true;
    if (this.goes) {
      this.run = 0;
      this.left = Math.max(0, this.left - GATHERS * dt);
      // The next one waits for the ground to be free.
      const isIn = pieces.every(({ out }) => out === 0);
      if (isIn && goal) this.plan(x, y, goal, wide);
      return;
    }
    this.run += SPROUTS * dt;
    // It only gets shorter: whoever goes back a little does not make it come out again.
    if (this.many > 0) this.upTo = Math.min(this.upTo, closest - Math.ceil(NEAR_ME / STEP));
    this.left = this.upTo * STEP;
  }

  private plan(x: number, y: number, goal: Place, wide: number): void {
    const [dx, dy] = [x - goal.x, y - goal.y],
      long = Math.max(1, Math.hypot(dx, dy)),
      start = wide + 3;
    this.many = Math.max(0, Math.min(PIECES, Math.floor((long - NEAR_ME - start) / STEP) + 1));
    this.upTo = this.many - 1;
    this.run = 0;
    this.left = this.many * STEP;
    this.goes = false;
    [this.toX, this.toY] = [goal.x, goal.y];
    // Round the heart, and not over it.
    const side = (goal.x + dx / 2) * -dy + (goal.y + dy / 2) * dx >= 0 ? 1 : -1,
      bend = Math.min(26, long * 0.15) * side;
    for (let i = 0; i < this.many; i++) {
      const far = start + i * STEP,
        p = far / long;
      // It never goes straight, but it starts and ends where it must.
      const loose = Math.min(1, far / 40, (long - far) / 40),
        aside = Math.sin(p * Math.PI) * bend + loose * (Math.sin(far * 0.085) * 6 + Math.sin(far * 0.031 + 1) * 5);
      const piece = this.pieces[i];
      piece.x = Math.round(goal.x + dx * p - (dy / long) * aside);
      piece.y = Math.round(goal.y + dy * p + (dx / long) * aside);
    }
    for (let i = 0; i < this.many; i++) {
      const piece = this.pieces[i],
        before = this.pieces[Math.max(0, i - 1)],
        after = this.pieces[Math.min(this.many - 1, i + 1)];
      const angle = this.many === 1 ? Math.atan2(-dy, -dx) : Math.atan2(before.y - after.y, before.x - after.x);
      piece.turn = turnOf(angle);
      piece.leans = (piece.turn + (i % 2 ? 3 : -3) + Math.round(dice(i) * 2 - 1) + TURNS) % TURNS;
    }
  }

  private drawRoot(dt: number): void {
    const { pieces, goes, upTo, run, left, many } = this;
    const { calm } = this.scene;
    for (let i = 0; i < PIECES; i++) {
      const piece = pieces[i];
      // It comes out from whoever plays, and goes back from there too.
      const stays = goes ? i * STEP < left : i <= upTo && (many - 1 - i) * STEP < run;
      if (!stays && piece.out === 0 && piece.open <= 0) continue;
      // Whoever follows it leaves it in flower.
      if (!goes && i > upTo && piece.out === 1 && piece.flower) piece.open = STAYS;
      piece.out = calm ? Number(stays) : Math.max(0, Math.min(1, piece.out + (stays ? dt : -dt) * GROWS));
      if (piece.open > 0) piece.open -= dt;
      this.drawPiece(piece, i, this.wide + 3 + i * STEP);
    }
  }

  private drawPiece(piece: Piece, i: number, far: number): void {
    const { images } = this;
    const { calm, time } = this.scene;
    const { edge, bark, vein, leaf, flower, x, y, turn, out, open } = piece;
    if (out > 0) {
      const size = out < 0.4 ? 0 : out < 0.8 || i % 7 === 3 ? 1 : 2;
      edge.texture = images.edges[size][turn];
      bark.texture = images.bark[size][turn];
      edge.visible = bark.visible = true;
      edge.position.set(x, y);
      bark.position.set(x, y);
      // From 0, where the light is, to 1, just after it.
      const since = calm ? 0.5 : ((((far + time * RUNS) / WAVE) % 1) + 1) % 1;
      vein.texture = images.veins[since < 0.14 ? 0 : since < 0.4 ? 1 : 2][turn];
      vein.visible = out > 0.5;
      vein.position.set(x, y);
      if (leaf) {
        leaf.texture = images.leaves[size][piece.leans];
        leaf.visible = true;
        leaf.position.set(x, y);
      }
    } else {
      hide(edge);
      hide(bark);
      hide(vein);
      hide(leaf);
    }
    if (!flower) return;
    if (open <= 0) return hide(flower);
    const grown = Math.min(1, (STAYS - open) * 6, open * 5);
    flower.texture = images.flowers[i % 8 ? 1 : 0][Math.max(0, Math.min(3, Math.floor(grown * 4)))];
    flower.visible = true;
    flower.position.set(x, y - 2);
  }

  /** The brightest of the sap, which runs to the goal and lights the grass around. */
  private drawLights(): void {
    const { lights, pieces } = this;
    const { calm, time } = this.scene;
    const start = this.wide + 3;
    for (let k = 0; k < lights.length; k++) {
      const light = lights[k];
      const far = k * WAVE - (calm ? WAVE / 2 : (time * RUNS) % WAVE) + WAVE * Math.ceil(start / WAVE) - start,
        at = Math.floor(far / STEP);
      const a = pieces[at],
        b = pieces[at + 1];
      if (at < 0 || !a || !b || a.out < 0.6 || b.out < 0.6 || Math.hypot(a.x - b.x, a.y - b.y) > 2.5 * STEP) {
        hide(light);
        continue;
      }
      const part = far / STEP - at;
      light.visible = true;
      light.scale.set(0.62);
      light.alpha = 0.9;
      light.position.set(a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part);
    }
  }

  private drawRing(): void {
    const { ring, glow, images, open, wide } = this;
    const { calm, time } = this.scene;
    const breath = calm ? 0 : Math.sin(time * 4);
    glow.visible = open > 0;
    if (open > 0) {
      glow.position.set(this.x, this.y);
      glow.scale.set((wide / 20) * open, (wide / 27) * open);
      glow.alpha = open * (0.62 + breath * 0.12);
    }
    for (let i = 0; i < FLOWERS; i++) {
      const flower = ring[i];
      // One after another.
      const out = Math.min(1, open * 2 - i / FLOWERS);
      flower.visible = out > 0;
      if (out <= 0) continue;
      const angle = (i / FLOWERS) * 2 * Math.PI + (calm ? 0 : time * 0.4),
        beat = calm ? 0 : Math.sin(time * 3 + i);
      flower.texture = images.flowers[i % 2][Math.max(0, Math.round(out * 2.4 + beat * 0.6))];
      flower.position.set(this.x + Math.cos(angle) * wide, this.y + Math.sin(angle) * wide * 0.7);
    }
  }
}
