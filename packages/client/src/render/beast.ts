import type { Sprite, TilingSprite } from 'pixi.js';
import { ARENA_RX, ARENA_RY, BEAST, TICK_RATE } from '@ce/shared';
import { SHELL_H, SHELL_W } from '../art/beast.ts';
import { lengthOf } from '../art/timeline.ts';
import { BEAST_CLIPS, BEAST_GESTURES, heart, type Mood, type Reaction } from '../entities/beast.ts';
import { createStance, heartbeat, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { rnd } from './fx.ts';
import { addSprite, type Scene } from './layers.ts';
import { arrived, moodOf, stepsAt, type Moment } from './moment.ts';

const LEGS = [
  [-190, -1],
  [180, -1],
  [-190, 1],
  [180, 1],
] as const;
/** Of a step at its usual pace. */
const STEP_SECONDS = Math.PI / 1.7;
/** How long its head is. */
const HEAD = 104;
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
    this.head = new Figure(layers, assets.sprite('px'), { parent: layers.land, hold: 0.5 });
    const tail = addSprite(layers.land, assets.leg);
    tail.scale.set(0.8, 0.4);
    tail.position.set(-ARENA_RX - 34, 0);
    addSprite(layers.land, assets.shell, 0, 0).position.set(-SHELL_W / 2, -(SHELL_H - 24) / 2);
    this.heart = new Figure(layers, assets.sprite('px'), { hold: 0.8 });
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
      this.legs[i].x = LEGS[i][0] + Math.cos(p) * 24;
      this.legs[i].scale.set(1 + Math.max(0, Math.sin(p)) * 0.07);
    }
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
    pose(assets, this.heart, heart.clips[now && now.beastHp < BEAST.hp * WEAK ? 'weak' : 'beat'], 0, 0, this.stance);
    this.heart.depth = 4;
    lights.add(0, 0, heart.light, heartbeat(time));
  }

  private drawHead(mood: Mood): void {
    const { assets, time } = this.scene;
    const { stance, head } = this;
    if (mood !== this.mood) {
      this.mood = mood;
      this.since = time;
    }
    const x = ARENA_RX - 4 + HEAD / 2;
    const gesture = this.reaction && BEAST_GESTURES[this.reaction];
    const age = (time - this.reactedAt) * TICK_RATE;
    const ticks = !gesture ? 0 : 'clip' in gesture ? lengthOf(assets.clip(gesture.clip).timeline) : gesture.ticks;
    if (age >= ticks) this.reaction = null;
    if (gesture && age < ticks && 'clip' in gesture) {
      stance.age = age;
      pose(assets, head, gesture, x, 0, stance);
      return;
    }
    stance.age = (time - this.since) * TICK_RATE;
    stance.progress = this.steps;
    pose(assets, head, BEAST_CLIPS[mood], x, 0, stance);
    if (!gesture || age >= ticks || !('motion' in gesture)) return;
    stance.progress = age / ticks;
    gesture.motion(head.body, stance);
  }
}
