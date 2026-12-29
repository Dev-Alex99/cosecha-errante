import type { Sprite, TilingSprite } from 'pixi.js';
import { ARENA_RX, ARENA_RY, BEAST, TICK_RATE } from '@ce/shared';
import { LIP, SHELL_H, SHELL_W } from '../art/land.ts';
import { lengthOf } from '../art/timeline.ts';
import { BEAST_EYE, BEAST_CLIPS, BEAST_GESTURES, heart, type Mood, type Reaction } from '../entities/beast.ts';
import { LANDSCAPE } from '../entities/land.ts';
import { createStance, heartbeat, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { rnd } from './fx.ts';
import { addSprite, crisp, type Scene } from './layers.ts';
import { arrived, moodOf, stepsAt, type Moment } from './moment.ts';

const LEGS = [
  [-190, -1],
  [180, -1],
  [-190, 1],
  [180, 1],
] as const;
/** Of a step at its usual pace. */
const STEP_SECONDS = Math.PI / 1.7;
/** Where its neck comes out, under the edge of the shell. */
const NECK = ARENA_RX + 14;
const EYE = { x: NECK + 62, y: 3 };
/** From the middle of the shell to where the heart took root. */
const HEART = 11;
/** Part of its life under which its heart is failing: the same as in the bar. */
const WEAK = 0.3;
/** The trees and rocks that pass by come back on the other side. */
const FAR = { x: 620, y: 330 } as const;

/** The land that goes by and the beast that walks over it, heart included. */
export class Beast {
  /** Steps it has taken, and the last time it did something with its head. */
  private steps = 0;
  private mood: Mood = 'walk';
  private since = 0;
  private reaction: Reaction | null = null;
  private reactedAt = 0;
  private readonly ground: TilingSprite;
  private readonly head: Figure;
  private readonly heart: Figure;
  private readonly legs: Sprite[];
  private readonly tail: Sprite;
  private readonly props: Sprite[] = [];
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene, ground: TilingSprite) {
    this.scene = scene;
    this.ground = ground;
    const { assets, layers } = scene;
    for (let i = 0; i < 34; i++) {
      const kinds = assets.clip(LANDSCAPE[i % LANDSCAPE.length]).layers.body!;
      const s = crisp(addSprite(layers.land, kinds[i % kinds.length]!.texture));
      s.position.set(rnd(-FAR.x, FAR.x), rnd(-FAR.y, FAR.y));
      this.props.push(s);
    }
    const shade = addSprite(layers.land, assets.shade);
    shade.position.set(6, LIP + 10);
    shade.alpha = 0.4;
    this.legs = LEGS.map(() => addSprite(layers.land, assets.leg));
    this.head = new Figure(layers, assets.sprite('px'), layers.land);
    this.tail = addSprite(layers.land, assets.tail, 1);
    this.tail.x = -ARENA_RX - 12;
    addSprite(layers.land, assets.shell, 0, 0).position.set(-SHELL_W / 2, -(SHELL_H - LIP) / 2);
    this.heart = new Figure(layers, assets.sprite('px'));
  }

  react(reaction: Reaction): void {
    this.reaction = reaction;
    this.reactedAt = this.scene.time;
  }

  /** In the menu, without a game, it walks by itself. The rest is the part of the world on the screen. */
  draw(dt: number, f: Moment | null, cameraY: number, width: number, height: number): void {
    const { assets, lights, time } = this.scene;
    const steps = f ? stepsAt(f) : this.steps + dt / STEP_SECONDS;
    // Another game starts from the beginning, and the land does not go back.
    const v = Math.max(0, steps - this.steps) * STEP_SECONDS * 34;
    this.steps = steps;
    this.ground.width = width + 2;
    this.ground.height = height + 2;
    this.ground.tilePosition.set(this.ground.tilePosition.x - v, -cameraY);
    for (let i = 0; i < this.legs.length; i++) {
      const p = (steps + (i === 0 || i === 3 ? 0 : 1)) * Math.PI;
      this.legs[i].position.set(
        Math.round(LEGS[i][0] + Math.cos(p) * 24),
        // The one that goes forward is in the air.
        Math.round(LEGS[i][1] * (ARENA_RY + 26) - Math.max(0, Math.sin(p)) * 5),
      );
    }
    this.tail.y = Math.round(Math.sin(steps * Math.PI) * 5);
    for (const s of this.props) {
      s.x -= v;
      if (s.x < -FAR.x) {
        s.x += FAR.x * 2;
        s.y = rnd(-FAR.y, FAR.y);
      }
    }
    this.stance.time = time;
    const now = f && (arrived(f) ? f.b : f.a);
    this.drawHead(now ? moodOf(now) : 'walk');
    pose(
      assets,
      this.heart,
      heart.clips[now && now.beastHp < BEAST.hp * WEAK ? 'weak' : 'beat'],
      0,
      HEART,
      this.stance,
    );
    this.heart.depth = 4;
    lights.add(0, 0, heart.light, heartbeat(time));
    if (this.mood !== 'die') lights.add(EYE.x, EYE.y, BEAST_EYE);
  }

  private drawHead(mood: Mood): void {
    const { assets, time } = this.scene;
    const { stance, head } = this;
    if (mood !== this.mood) {
      this.mood = mood;
      this.since = time;
    }
    stance.steps = this.steps;
    const gesture = this.reaction && BEAST_GESTURES[this.reaction];
    if (gesture) {
      stance.age = (time - this.reactedAt) * TICK_RATE;
      if (stance.age < lengthOf(assets.clip(gesture.clip).timeline)) {
        pose(assets, head, gesture, NECK, 0, stance);
        return;
      }
      this.reaction = null;
    }
    stance.age = (time - this.since) * TICK_RATE;
    pose(assets, head, BEAST_CLIPS[mood], NECK, 0, stance);
  }
}
