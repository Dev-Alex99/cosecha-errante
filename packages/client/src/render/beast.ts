import type { Sprite, TilingSprite } from 'pixi.js';
import { ARENA_RX, ARENA_RY, BEAST, Phase, TICK_RATE, type Snapshot } from '@ce/shared';
import { LIP, SHELL_H, SHELL_W } from '../art/land.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import {
  BEAST_CLIPS,
  BEAST_EYE,
  BEAST_GESTURES,
  BREATH,
  CROWN,
  DUST,
  HEART,
  SPARKS,
  heart,
  type Mood,
  type Reaction,
} from '../entities/beast.ts';
import { LANDSCAPE } from '../entities/land.ts';
import { Blooms } from './blooms.ts';
import { BEAT, RACE, createStance, heartbeat, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { rnd } from './fx.ts';
import { addSprite, crisp, type Scene } from './layers.ts';
import { OneShots } from './one-shots.ts';
import type { Route } from '../entities/biomes.ts';
import { Scenery } from './country.ts';
import { arrived, moodOf, stepsAt, Swallowed, type FrameData } from './moment.ts';

/** The middle of the stride of each one, and its side. Further out, the foot would come off the shell. */
const LEGS = [
  [-183, -1],
  [173, -1],
  [-183, 1],
  [173, 1],
] as const;
/** Of a step at its usual pace. */
const STEP_SECONDS = Math.PI / 1.7;
/** Of land that goes by in a step. A foot on the ground goes back as much, and one in the air makes up for it. */
const STRIDE = STEP_SECONDS * 34;
/** Where its neck comes out, under the edge of the shell. */
const NECK = ARENA_RX + 14;
const EYE = { x: NECK + 62, y: 3 };
const NOSE = { x: NECK + 100, y: -14 };
/** The middle of the fire. */
const FIRE = { x: NECK + 134, y: 10 };
/** Part of its life under which its heart is failing: the same as in the bar. */
const WEAK = 0.3;
/** Seconds that the flowers of its head take to open. */
const GLADDENS = 0.5;
/** The trees and rocks that pass by come back on the other side. */
const FAR = { x: 620, y: 330 } as const;
/** Its flowers wait for the game to start, and are still there when it arrives. */
const blossoms = ({ phase, content }: Snapshot): boolean => content && phase !== Phase.Lobby && phase !== Phase.Lost;

/** The land that goes by and the beast that walks over it, heart included. */
export class Beast {
  /** Steps it has taken, and the last time it did something with its head. */
  private steps = 0;
  private mood: Mood = 'walk';
  private since = 0;
  private reaction: Reaction | null = null;
  private reactedAt = 0;
  /** It is content, and will show it when it has finished what it chews. */
  private pleased = false;
  private readonly ground: TilingSprite;
  private readonly head: Figure;
  private readonly heart: Figure;
  private readonly legs: Sprite[];
  private readonly tail: Sprite;
  private readonly shade: Sprite;
  private readonly props: Sprite[] = [];
  private readonly dust: OneShots;
  private readonly hurry = new Swallowed();
  private readonly fed = new Swallowed();
  private readonly blooms: Blooms;
  private readonly crown: Figure;
  /** How open its flowers are, from 0 to 1. */
  private glad = 0;
  private readonly stance = createStance();
  private readonly scene: Scene;
  /** Only in the prototype of the biomes (#128). */
  private readonly scenery: Scenery | null;

  constructor(scene: Scene, ground: TilingSprite, route: Route | null) {
    this.scene = scene;
    this.ground = ground;
    const { assets, layers } = scene;
    this.scenery = route && new Scenery(scene, route);
    ground.visible = !route;
    for (let i = 0; i < (route ? 0 : 34); i++) {
      const kinds = assets.clip(LANDSCAPE[i % LANDSCAPE.length]).layers.body!;
      const s = crisp(addSprite(layers.land, kinds[i % kinds.length]!.texture));
      s.position.set(rnd(-FAR.x, FAR.x), rnd(-FAR.y, FAR.y));
      this.props.push(s);
    }
    const shade = (this.shade = addSprite(layers.land, assets.shade));
    shade.position.set(6, LIP + 10);
    shade.alpha = 0.4;
    this.legs = LEGS.map(() => addSprite(layers.land, assets.leg));
    this.head = new Figure(layers, assets.sprite('px'), layers.land);
    this.tail = addSprite(layers.land, assets.tail, 1);
    this.tail.x = -ARENA_RX - 12;
    if (this.scenery) {
      layers.land.addChildAt(this.scenery.hat, layers.land.getChildIndex(this.head.body) + 1);
      layers.land.addChild(this.scenery.terrain.shell);
    } else addSprite(layers.land, assets.shell, 0, 0).position.set(-SHELL_W / 2, -(SHELL_H - LIP) / 2);
    this.blooms = new Blooms(scene);
    this.crown = new Figure(layers, assets.sprite('px'), layers.land);
    this.heart = new Figure(layers, assets.sprite('px'));
    this.dust = new OneShots(scene);
  }

  react(reaction: Reaction): void {
    if (reaction === 'pleased' && this.reaction) {
      this.pleased = true;
      return;
    }
    if (reaction === 'sigh') this.pleased = false;
    this.reaction = reaction;
    this.reactedAt = this.scene.time;
  }

  /** In the menu, without a game, it walks by itself. The rest is the part of the world on the screen. */
  draw(dt: number, f: FrameData | null, cameraX: number, cameraY: number, width: number, height: number): void {
    const { assets, lights, time, stage } = this.scene;
    const rise = stage?.rise ?? 1;
    const steps = stage ? stage.land : f ? stepsAt(f) : this.steps + dt / STEP_SECONDS;
    // Another game starts from the beginning, and the land does not go back.
    const v = Math.max(0, steps - this.steps) * STRIDE;
    const lands = Math.floor(steps) > Math.floor(this.steps);
    this.steps = steps;
    this.ground.width = width + 2;
    this.ground.height = height + 2;
    this.ground.tilePosition.set(this.ground.tilePosition.x - v, -cameraY);
    for (let i = 0; i < this.legs.length; i++) {
      // Up to 1 it is in the air, and from there to 2, on the ground.
      const p = (steps + (i === 0 || i === 3 ? 0 : 1)) % 2;
      const ahead = p < 1 ? -Math.cos(p * Math.PI) / 2 : 1.5 - p;
      this.legs[i].position.set(
        Math.round(LEGS[i][0] + ahead * STRIDE),
        Math.round(LEGS[i][1] * (ARENA_RY + 26 - (1 - rise) * 52) - Math.max(0, Math.sin(p * Math.PI)) * 5),
      );
    }
    this.shade.alpha = 0.4 * rise;
    this.tail.x = -ARENA_RX - 12 + (1 - rise) * 70;
    // Content, it wags it too.
    this.tail.y = Math.round(Math.sin(steps * Math.PI) * 5 + Math.sin(steps * Math.PI * 3) * 4 * this.glad);
    for (const s of this.props) {
      s.x -= v;
      if (s.x < -FAR.x) {
        s.x += FAR.x * 2;
        s.y = rnd(-FAR.y, FAR.y);
      }
    }
    this.stance.time = time;
    const now = f && (arrived(f) ? f.b : f.a);
    const mood = now ? moodOf(now, this.hurry.seen(now.haste > 0, time * TICK_RATE)) : 'walk',
      runs = mood === 'run',
      content = this.fed.seen(now !== null && blossoms(now), time * TICK_RATE);
    this.glad = Math.max(0, Math.min(1, this.glad + (content ? dt : -dt) / GLADDENS));
    this.blooms.draw(dt, content);
    this.drawHead(mood);
    this.drawCrown();
    if (this.scenery) {
      this.scenery.draw(steps * STRIDE, v, f, cameraX, cameraY, width, height);
      this.scenery.clothe(this.legs, this.tail);
      this.scenery.wear(this.head.body, assets.clip('beast.eat'));
      if (lands && v > 0) this.leavePrints(this.scenery);
    }
    if (rise < 0.5) {
      // Still under the shell.
      this.head.hide();
      if (this.scenery) this.scenery.hat.visible = false;
    }
    if (runs && lands) this.kickDust();
    this.dust.draw();
    const beat = now && now.beastHp < BEAST.hp * WEAK ? 'weak' : runs ? 'race' : 'beat';
    pose(assets, this.heart, heart.clips[beat], 0, HEART, this.stance);
    this.heart.depth = 4;
    lights.add(0, 0, heart.light, heartbeat(time, runs ? RACE : BEAT));
    if (this.mood !== 'die' && rise === 1) lights.add(EYE.x, EYE.y, BEAST_EYE);
    this.lightFire(runs);
  }

  /** Of what it breathes after a chilli and of its sparks, only while they are seen: with its mouth full there are none. */
  private lightFire(runs: boolean): void {
    const { lights } = this.scene;
    const since = this.reaction === 'eatChili' ? this.stance.age : this.reaction ? 0 : BREATH.to;
    if (since >= BREATH.from && since < BREATH.to) lights.add(FIRE.x, FIRE.y, BREATH.light);
    else if (runs && since >= BREATH.to) lights.add(NOSE.x, NOSE.y, SPARKS);
  }

  private leavePrints(scenery: Scenery): void {
    const even = Math.floor(this.steps) % 2 === 0;
    for (let i = 0; i < this.legs.length; i++) {
      if ((i === 0 || i === 3) === even) continue;
      const { x, y } = this.legs[i];
      this.dust.add(this.scene.assets.clip(scenery.step(x, y).puff), x, y + 4);
    }
    if (even && scenery.at(NOSE.x).name === 'ice')
      this.dust.add(this.scene.assets.clip('ice.breath'), NOSE.x + 6, NOSE.y + 6);
  }

  /** The two feet that have just landed. */
  private kickDust(): void {
    const even = Math.floor(this.steps) % 2 === 0;
    for (let i = 0; i < this.legs.length; i++)
      if ((i === 0 || i === 3) !== even)
        this.dust.add(this.scene.assets.clip(DUST.clip), this.legs[i].x, this.legs[i].y);
  }

  /** Its flowers go wherever its head is: as far from their place as its picture is from its own. */
  private drawCrown(): void {
    const { assets } = this.scene;
    const { body } = this.head;
    if (this.glad === 0) {
      this.crown.hide();
      return;
    }
    const still = assets.clip(BEAST_CLIPS.walk.clip).layers.body![0]!,
      art = assets.clip(CROWN.clip),
      frame = frameAt(art.timeline, this.glad * lengthOf(art.timeline));
    const x = NECK + (still.ax - body.anchor.x) * still.texture.width,
      y = (still.ay - body.anchor.y) * still.texture.height;
    this.crown.draw(art, frame, Math.round(x), Math.round(y), this.stance);
  }

  private drawHead(mood: Mood): void {
    const { assets, time, stage } = this.scene;
    const neck = NECK - (1 - (stage?.rise ?? 1)) * 190;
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
        pose(assets, head, gesture, neck, 0, stance);
        return;
      }
      this.reaction = null;
      if (this.pleased) {
        this.pleased = false;
        this.react('pleased');
        return;
      }
    }
    stance.age = (time - this.since) * TICK_RATE;
    pose(assets, head, BEAST_CLIPS[mood], neck, 0, stance);
  }
}
