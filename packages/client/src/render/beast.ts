import { Sprite, type TilingSprite } from 'pixi.js';
import { ARENA_RX, ARENA_RY } from '@ce/shared';
import { SHELL_H, SHELL_W } from '../art/beast.ts';
import { heart } from '../entities/beast.ts';
import { createStance, heartbeat, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { rnd } from './fx.ts';
import { addSprite, type Scene } from './layers.ts';

const LEGS = [
  [-190, -1],
  [180, -1],
  [-190, 1],
  [180, 1],
] as const;
/** The trees and rocks that pass by come back on the other side. */
const FAR = { x: 620, y: 330 } as const;

/** The land that goes by and the beast that walks over it, heart included. */
export class Beast {
  private walked = 0;
  private readonly ground: TilingSprite;
  private readonly head: Sprite;
  private readonly heart: Figure;
  private readonly legs: Sprite[];
  private readonly props: Sprite[] = [];
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene, ground: TilingSprite) {
    this.scene = scene;
    this.ground = ground;
    const { assets, layers } = scene;
    for (let i = 0; i < 34; i++) {
      const s = addSprite(layers.land, assets.sprite(i % 3 ? 'tree' : 'rock'), 0.5, 1);
      s.position.set(rnd(-FAR.x, FAR.x), rnd(-FAR.y, FAR.y));
      s.tint = 0xa9b8a0;
      this.props.push(s);
    }
    this.legs = LEGS.map(([x, side]) => {
      const leg = addSprite(layers.land, assets.leg);
      leg.position.set(x, side * (ARENA_RY + 26));
      return leg;
    });
    this.head = addSprite(layers.land, assets.head, 0, 0.5);
    const tail = addSprite(layers.land, assets.leg);
    tail.scale.set(0.8, 0.4);
    tail.position.set(-ARENA_RX - 34, 0);
    addSprite(layers.land, assets.shell, 0, 0).position.set(-SHELL_W / 2, -(SHELL_H - 24) / 2);
    this.heart = new Figure(layers, assets.sprite('px'), { hold: 0.8 });
  }

  /** `speed` is 1 at its usual pace. The rest is the part of the world on the screen. */
  draw(dt: number, speed: number, cameraY: number, width: number, height: number): void {
    const { assets, lights, time } = this.scene;
    this.walked += dt * speed * 1.7;
    const v = speed * 34 * dt;
    this.ground.width = width + 2;
    this.ground.height = height + 2;
    this.ground.tilePosition.set(this.ground.tilePosition.x - v, -cameraY);
    for (let i = 0; i < this.legs.length; i++) {
      const p = this.walked + (i === 0 || i === 3 ? 0 : Math.PI);
      this.legs[i].x = LEGS[i][0] + Math.cos(p) * 24;
      this.legs[i].scale.set(1 + Math.max(0, Math.sin(p)) * 0.07);
    }
    this.head.position.set(ARENA_RX - 4 + Math.sin(this.walked * 2) * 3, Math.sin(this.walked) * 4);
    for (const s of this.props) {
      s.x -= v;
      if (s.x < -FAR.x) {
        s.x += FAR.x * 2;
        s.y = rnd(-FAR.y, FAR.y);
      }
    }
    this.stance.time = time;
    pose(assets, this.heart, heart.clip, 0, 0, this.stance);
    this.heart.depth = 4;
    lights.add(0, 0, heart.light, heartbeat(time));
  }
}
