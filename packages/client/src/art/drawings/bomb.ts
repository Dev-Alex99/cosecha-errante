import type { EntityDrawing } from '../drawing.ts';
import { gourd } from '../gourd.ts';
import { blast } from '../blast.ts';
import { INK, SIGNS } from '../palette.ts';
import { cycle, film, flame, shadow, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The pumpkin that a player throws, held by its middle, and what it does where it lands.

const SIDE = 112;
const MIDDLE = SIDE / 2;
const blank = (): Sketch => new Sketch(SIDE, SIDE);

/** It turns over in the air with its stem lit. Its shadow says where it is. */
function thrown(turn: number): Pose {
  const angle = turn * Math.PI * 2;
  const tip = { x: MIDDLE + Math.sin(angle) * 8, y: MIDDLE - Math.cos(angle) * 8 };
  return {
    ground: shadow(blank(), MIDDLE, MIDDLE, 5),
    body: gourd(blank(), { x: MIDDLE, y: MIDDLE, rx: 6.4, ry: 5.4, rolled: turn }),
    glow: flame(blank(), tip.x, tip.y + 1, 7, turn * 2).dot(tip.x, tip.y, SIGNS.spark),
  };
}

export default {
  pack: 'start',
  size: { width: SIDE, height: SIDE },
  feet: { x: MIDDLE, y: MIDDLE },
  outline: INK,
  clips: {
    fly: film(cycle(8, thrown), { ticks: 1.5, loop: true }),
    boom: blast(SIDE, 48),
  },
} satisfies EntityDrawing;
