import { Texture, type Sprite } from 'pixi.js';
import { INK, RAMPS } from '../art/palette.ts';
import { Growth } from '../growth/brush.ts';
import { still } from '../growth/living.ts';
import { addSprite, type Scene } from '../render/layers.ts';

/** From the middle to where each of its four strokes starts, and how long they are. In units. */
const GAP = 3,
  LONG = 4;

/** Light with a dark edge: on the snow one of them is seen, and on the lava the other. */
export const SIGHT_TONES = { edge: INK, stroke: RAMPS.linen[4] } as const;
function draw(): Growth {
  const middle = GAP + LONG + 1;
  const on = new Growth(2 * middle, 2 * middle);
  // Its middle is between two pixels, and so are its strokes, which have two across.
  const stroke = (from: number, to: number, half: number, color: string): void => {
    for (let far = from; far < to; far++)
      for (let i = -half; i < half; i++)
        for (const along of [far, -far - 1]) {
          on.dot(middle + along, middle + i, color);
          on.dot(middle + i, middle + along, color);
        }
  };
  stroke(GAP - 1, GAP + LONG + 1, 2, SIGHT_TONES.edge);
  stroke(GAP, GAP + LONG, 1, SIGHT_TONES.stroke);
  return on;
}

/** Where whoever plays aims, which with a mouse the arrow already says. */
export class Sight {
  private readonly sprite: Sprite;

  constructor(scene: Scene) {
    const texture = Texture.from(still(draw()));
    texture.source.scaleMode = 'nearest';
    // Over whatever is there: it is small, and it has to be found at a glance.
    this.sprite = addSprite(scene.layers.signs, texture);
    this.sprite.visible = false;
  }

  put(x: number, y: number): void {
    this.sprite.visible = true;
    this.sprite.position.set(x, y);
  }
  hide(): void {
    if (this.sprite.visible) this.sprite.visible = false;
  }
}
