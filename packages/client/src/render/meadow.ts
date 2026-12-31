import { TilingSprite, type Container, type Sprite } from 'pixi.js';
import type { BiomeId } from '@ce/shared';
import { framesOf, type Assets } from '../art/atlas.ts';
import { LANDSCAPE } from '../entities/land.ts';
import { rnd } from './fx.ts';
import { addSprite, crisp, type Scene } from './layers.ts';

/** Where the meadow ends, if there is anything else. `Crossing` is one. */
export interface Border {
  /** What there is behind it, and at that point of the world. Null is the meadow. */
  readonly behind: BiomeId | null;
  at(x: number): BiomeId | null;
}
const NONE: Border = { behind: null, at: () => null };

/** The trees and rocks that pass by come back on the other side. */
const FAR = { x: 620, y: 330 } as const;
const PROPS = 34;

/** Of the land, the size of the screen: it is under the world, and does not move with the camera. */
export const meadowGround = ({ ground }: Assets): TilingSprite =>
  new TilingSprite({ texture: ground, width: 100, height: 100 });

/**
 * The land that is there while no biome has arrived, and for good on a card that cannot draw them. Where the first one
 * has got to, it is no longer seen.
 */
export class Meadow {
  private readonly ground: TilingSprite;
  private readonly props: Sprite[] = [];

  constructor({ assets }: Scene, ground: TilingSprite, stand: Container) {
    this.ground = ground;
    for (let i = 0; i < PROPS; i++) {
      const kinds = framesOf(assets, LANDSCAPE[i % LANDSCAPE.length], 'body');
      const s = crisp(addSprite(stand, kinds[i % kinds.length].texture));
      s.position.set(rnd(-FAR.x, FAR.x), rnd(-FAR.y, FAR.y));
      this.props.push(s);
    }
  }

  /** `gone`: units of land since the last frame. */
  draw(border: Border | undefined, gone: number, cameraY: number, width: number, height: number): void {
    const { ground } = this,
      { behind } = (border ??= NONE),
      seen = behind === null;
    if (ground.visible !== seen) ground.visible = seen;
    if (seen) {
      ground.width = width + 2;
      ground.height = height + 2;
      ground.tilePosition.set(ground.tilePosition.x - gone, -cameraY);
    }
    for (const s of this.props) {
      if (seen) {
        s.x -= gone;
        if (s.x < -FAR.x) {
          s.x += FAR.x * 2;
          s.y = rnd(-FAR.y, FAR.y);
        }
      }
      const visible = seen && border.at(s.x) === null;
      if (s.visible !== visible) s.visible = visible;
    }
  }
}
