import { Container, Texture, type Sprite } from 'pixi.js';
import { ARENA_RX, ARENA_RY, BEAST, MOUTH, Phase, TICK_RATE, isAtMouth, type Snapshot } from '@ce/shared';
import { framesOf, type Frame as Picture } from '../art/atlas.ts';
import { LIP } from '../art/land.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import {
  ALONE,
  BEAST_CLIPS,
  BEAST_EYE,
  CRIES,
  BEAST_GESTURES,
  BREATH,
  CROWN,
  DUST,
  HAT,
  HEART,
  HEART_DEPTH,
  LIES,
  SPARKS,
  heart,
  type Mood,
  type Reaction,
} from '../entities/beast.ts';
import { Blooms } from './blooms.ts';
import { BEAT, RACE, createStance, heartbeat, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { addSprite, crisp, show, type Scene } from './layers.ts';
import { OneShots } from './one-shots.ts';
import { arrived, moodOf, Swallowed, type FrameData } from './moment.ts';
import type { Pass } from './pass.ts';
import { Sated } from './sated.ts';
import type { Savour } from './savour.ts';
import type { Village } from './village.ts';
import type { Frame, Scenery } from './scenery.ts';
import { Way } from './way.ts';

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
/** Of the times in a row that it refuses something, in how many it shakes its head; and seconds after which it is as the first time. */
const SHAKES_EVERY = 4;
const FORGETS = 4;
const EYE = { x: NECK + 62, y: 3 };
const NOSE = { x: NECK + 100, y: -14 };
/** The middle of the fire. */
const FIRE = { x: NECK + 134, y: 10 };
/** Part of its life under which its heart is failing: the same as in the bar. */
const WEAK = 0.3;
/** Seconds that the flowers of its head take to open. */
const GLADDENS = 0.5;
/** Its flowers wait for the game to start, and with the last dawn they all open. */
const blossoms = ({ phase, content }: Snapshot): boolean => phase === Phase.Won || (content && phase === Phase.Playing);

const wear = (s: Sprite, texture: Texture): void => {
  if (s.texture !== texture) s.texture = texture;
};

/** Until what brings the village arrives, it stands there. */
const AWAKE = { low: 0, drop: 0 };

/** Seconds in which nothing is seen after the village, as many as `#asleep` waits in style.css, and until all of it has been. */
const DARK = 0.3,
  LOOKED = 4;

/** The beast that walks, heart included. With its steps, the land goes by. */
export class Beast {
  /** Steps it has taken, and the last time it did something with its head. */
  private steps = 0;
  private mood: Mood = 'walk';
  private since = 0;
  reaction: Reaction | null = null;
  private reactedAt = 0;
  /** How many times it has done something by itself in the menu, and seconds since the last one. */
  private whims = 0;
  private idle = 0;
  /** It is content, and will show it when it has finished what it chews. */
  private pleased = false;
  private readonly head: Figure;
  /** Its head where it always is. */
  private readonly still: Picture;
  private readonly heart: Figure;
  private readonly legs: Sprite[];
  private readonly tail: Sprite;
  private readonly shade: Sprite;
  /** How much lower its head is because it has lain down. */
  private drop = 0;
  /** What the biome has left on its head. */
  private readonly hat: Sprite;
  private readonly dust: OneShots;
  private readonly hurry = new Swallowed();
  private readonly fed = new Swallowed();
  private readonly sated = new Sated();
  /** How many times in a row it has not wanted what it was given. */
  private refusals = 0;
  private readonly blooms: Blooms;
  private readonly crown: Figure;
  /** The mountains where each stretch ends, a few minutes later, and their place. */
  pass: Pass | null = null;
  readonly mountains = new Container();
  /** The village where it rests the day after, and its place. */
  village: Village | null = null;
  /** Whether the largest letters are on the screen, or about to be: some things of the village wait for them. */
  isTitled: () => boolean = () => false;
  readonly valley = new Container();
  /** What seasoning does to it. Null until its part of the code arrives. */
  savour: Savour | null = null;
  /** How far to a side its head is because it liked what it ate. */
  private shiver = 0;
  /** In this frame, it has begun to go down to it, or it has woken up far from it. */
  leaves = false;
  wakes = false;
  /** Seconds since it woke up. */
  awake = Infinity;
  private readonly way = new Way();
  /** How open its flowers are, from 0 to 1. */
  private glad = 0;
  /** What runs down its cheek after an onion. */
  private tears: Figure | null = null;
  private readonly stance = createStance();
  private readonly scene: Scene;
  private readonly scenery: Scenery;

  /** Over the land that `scenery` has already put there. */
  constructor(scene: Scene, scenery: Scenery) {
    this.scene = scene;
    this.scenery = scenery;
    const { assets, layers } = scene;
    layers.land.addChild(this.mountains, this.valley);
    this.shade = addSprite(layers.land, assets.shade);
    this.shade.alpha = 0.4;
    this.legs = LEGS.map(() => addSprite(layers.land, assets.leg));
    [this.still] = framesOf(assets, 'beast.walk', 'body');
    this.head = new Figure(layers, assets.sprite('px'), layers.land);
    this.hat = crisp(addSprite(layers.land, assets.sprite('px')));
    this.hat.visible = false;
    this.tail = addSprite(layers.land, assets.tail, 1);
    this.tail.x = -ARENA_RX - 12;
    scenery.cover();
    this.blooms = new Blooms(scene);
    this.crown = new Figure(layers, assets.sprite('px'), layers.land);
    this.heart = new Figure(layers, assets.sprite('px'));
    this.dust = new OneShots(scene);
  }

  /** The light of a dawn at the pass is still coming in. */
  get dawns(): boolean {
    return this.pass?.dawns ?? false;
  }

  /** The day of the village, and how much of the way down to it it has walked, from 0 to 1. */
  get stops(): boolean {
    return this.way.stops;
  }
  get comes(): number {
    return this.way.comes;
  }

  /** They have just opened their eyes in another land, and there is still something to see. */
  get isNew(): boolean {
    return this.awake < LOOKED;
  }

  /** They have just woken up, and it is still dark. */
  get isDark(): boolean {
    return this.awake < DARK;
  }

  react(reaction: Reaction): void {
    if (reaction === 'pleased' && this.reaction) {
      this.pleased = true;
      return;
    }
    if (reaction === 'sigh') this.pleased = false;
    if (reaction === 'refuse') {
      // Whoever goes on giving it more does not make it start again, nor shake its head every time.
      if (this.reaction === 'refuse' || this.reaction === 'shun') return;
      if (this.scene.time - this.reactedAt > FORGETS) this.refusals = 0;
      this.reaction = this.refusals++ % SHAKES_EVERY === 0 ? 'refuse' : 'shun';
    } else {
      this.refusals = 0;
      this.reaction = reaction;
    }
    this.reactedAt = this.scene.time;
  }

  /** In the menu it looks back at whoever is choosing, or shuts its eye and enjoys the walk. */
  private amuse(dt: number): void {
    this.idle += dt;
    if (this.idle < ALONE.every) return;
    this.idle = 0;
    this.react(ALONE.does[this.whims++ % ALONE.does.length]);
  }

  /** In the menu, without a game, it walks by itself. It stands there for whoever asks for calm. */
  draw(dt: number, f: FrameData | null, frame: Frame): void {
    const { assets, lights, time, calm } = this.scene;
    const waits = f === null && calm;
    if (!f && !calm) this.amuse(dt);
    const now = f && (arrived(f) ? f.b : f.a);
    const { way } = this;
    const { stops } = way;
    if (f && now) way.step(f, now, dt);
    this.leaves = way.stops && !stops && way.rests;
    this.wakes = stops && !way.stops;
    this.awake = this.wakes ? 0 : this.awake + dt;
    const steps = f ? way.steps : waits ? this.steps : this.steps + dt / STEP_SECONDS;
    // Another connection in the middle of a border: whoever plays was looking at it, and it goes on from where it was.
    const follows = f?.anew === true && this.scenery.goesInto(f.biome);
    // Its way can start again from the beginning, and the land does not go back.
    const taken = follows ? 0 : Math.max(0, steps - this.steps),
      lands = Math.floor(steps) > Math.floor(this.steps);
    // No frame is so long: whoever plays was looking somewhere else. And when they wake up it is still dark.
    // Standing, it never gets to the land that has just arrived.
    const unseen = waits || (f?.anew === true && !follows) || taken > 1 || this.awake < DARK;
    this.steps = steps;
    this.scenery.opens(f !== null && way.opens);
    // While it looks at the sun, what there is beyond the pass waits for it.
    const passes = f && way.rests ? 0 : dt;
    this.scenery.draw(passes, f, taken * STRIDE, unseen, frame, f ? way.left * STRIDE : Infinity);
    const anew = f?.anew === true,
      { village } = this;
    village?.rest.step(dt, way, time, anew);
    const { low, drop } = village?.rest ?? AWAKE;
    this.drop = drop;
    this.shade.position.set(6, LIP + 10 - LIES.shade * low);
    for (let i = 0; i < this.legs.length; i++) {
      // Up to 1 it is in the air, and from there to 2, on the ground.
      const p = (steps + (i === 0 || i === 3 ? 0 : 1)) % 2;
      const ahead = p < 1 ? -Math.cos(p * Math.PI) / 2 : 1.5 - p;
      this.legs[i].position.set(
        Math.round(LEGS[i][0] + ahead * STRIDE * (1 - low) - Math.sign(LEGS[i][0]) * LIES.feet.x * low),
        Math.round(
          LEGS[i][1] * (ARENA_RY + 26 - LIES.feet.y * low) - Math.max(0, Math.sin(p * Math.PI)) * 5 * (1 - low),
        ),
      );
    }
    // Content, it wags it too.
    this.tail.y = Math.round(Math.sin(steps * Math.PI) * 5 + Math.sin(steps * Math.PI * 3) * 4 * this.glad);
    this.pass?.draw(dt, now, way.near * STRIDE, f ? way.lit : 0, way.shut);
    if (village) village.titled = this.isTitled();
    village?.draw(dt, f && way.stops ? f.village : null, way.toVillage * STRIDE, anew);
    this.stance.time = time;
    const does = now ? moodOf(now, this.hurry.seen(now.haste > 0, time * TICK_RATE)) : 'walk',
      // Until it has looked at the sun enough: then it goes on.
      usual = f && way.rests ? 'arrive' : does === 'arrive' ? 'content' : does === 'doze' && low < 0.6 ? 'rest' : does,
      mood = now && this.isFull(now) && usual === 'trot' ? 'full' : usual,
      runs = mood === 'run',
      content = this.fed.seen(now !== null && blossoms(now), time * TICK_RATE);
    this.glad = Math.max(0, Math.min(1, this.glad + (content ? dt : -dt) / GLADDENS));
    // The forest that the Queen brings opens the same ones, whatever it has eaten.
    this.blooms.draw(dt, content, now?.phase === Phase.Playing ? this.scenery.forest : 0);
    this.shiver = this.savour?.shiver() ?? 0;
    this.drawHead(mood);
    this.savour?.draw(NECK, this.drop, runs);
    this.drawCrown();
    this.drawTears(now !== null && now.tearful > 0);
    this.dress();
    if (lands) this.stamp(runs);
    this.dust.draw();
    const beat = now && now.beastHp < BEAST.hp * WEAK ? 'weak' : runs ? 'race' : 'beat';
    pose(assets, this.heart, heart.clips[beat], 0, HEART, this.stance);
    this.heart.depth = HEART_DEPTH;
    lights.add(0, 0, heart.light, heartbeat(time, runs ? RACE : BEAT));
    if (this.mood !== 'die' && this.mood !== 'doze') lights.add(EYE.x, EYE.y, BEAST_EYE);
    this.lightFire(runs);
  }

  /** Of what it breathes after a chilli and of its sparks, only while they are seen: with its mouth full there are none. */
  private lightFire(runs: boolean): void {
    const { lights } = this.scene;
    const since = this.reaction === 'eatChili' ? this.stance.age : this.reaction ? 0 : BREATH.to;
    if (since >= BREATH.from && since < BREATH.to) lights.add(FIRE.x, FIRE.y, BREATH.light);
    else if (runs && since >= BREATH.to) lights.add(NOSE.x, NOSE.y, SPARKS);
  }

  /** The two feet that have just landed: what they leave on the ground and what they raise. */
  private stamp(runs: boolean): void {
    const { assets } = this.scene,
      even = Math.floor(this.steps) % 2 === 0;
    for (let i = 0; i < this.legs.length; i++) {
      if ((i === 0 || i === 3) === even) continue;
      const { x, y } = this.legs[i];
      const card = this.scenery.cardAt(x);
      if (card) this.dust.add(assets.clip(card.puff), x, y + 4);
      if (runs) this.dust.add(assets.clip(DUST.clip), x, y);
      this.scenery.step(x, y);
    }
    const breath = even && this.scenery.cardAt(NOSE.x)?.breath;
    if (breath) this.dust.add(assets.clip(breath), NOSE.x + 6, NOSE.y + 6);
  }

  /** How far its head is from its place, on each axis: whatever it wears goes with it. */
  private nod(axis: 'x' | 'y'): number {
    const { still } = this,
      { anchor } = this.head.body;
    return axis === 'x'
      ? (still.ax - anchor.x) * still.texture.width + this.shiver
      : (still.ay - anchor.y) * still.texture.height;
  }

  /** What the biome has left on it. */
  private dress(): void {
    const { scenery, tail, hat } = this,
      { assets, time } = this.scene;
    for (const s of this.legs) wear(s, scenery.skinAt(s.x + 40, 'leg'));
    wear(tail, scenery.skinAt(tail.x, 'tail'));
    const card = scenery.cardAt(ARENA_RX + 60);
    if (!card) {
      show(hat, null);
      return;
    }
    const { timeline, layers } = assets.clip(card.head);
    const frame = timeline.loop ? frameAt(timeline, time * TICK_RATE) : 0;
    show(hat, layers.body?.[frame]);
    hat.position.set(Math.round(NECK + HAT.x + this.nod('x')), Math.round(HAT.y + this.drop + this.nod('y')));
  }

  /** Nothing more fits in it, and somebody is at its mouth. Until its drawing arrives, it goes on as it was. */
  private isFull({ food, players }: Snapshot): boolean {
    if (!this.sated.see(food) || this.scene.assets.sprite('full-beast.calm') === Texture.EMPTY) return false;
    for (let i = 0; i < players.length; i++) {
      const { absent, downed, x, y } = players[i];
      if (!absent && !downed && isAtMouth(x, y)) return true;
    }
    return false;
  }

  private drawCrown(): void {
    const { assets } = this.scene;
    if (this.glad === 0) {
      this.crown.hide();
      return;
    }
    const art = assets.clip(CROWN.clip),
      frame = frameAt(art.timeline, this.glad * lengthOf(art.timeline));
    this.crown.draw(art, frame, Math.round(NECK + this.nod('x')), Math.round(this.drop + this.nod('y')), this.stance);
  }

  /** Its gesture has its own. */
  private drawTears(cries: boolean): void {
    if (!cries || this.reaction) {
      this.tears?.hide();
      return;
    }
    const { assets, layers, time } = this.scene;
    this.tears ??= new Figure(layers, assets.sprite('px'), layers.land);
    const art = assets.clip(CRIES.clip);
    // Drawn from where it is fed, as those of the meal.
    const x = Math.round(MOUTH.x + 20 + this.nod('x')),
      y = Math.round(MOUTH.y + this.drop + this.nod('y'));
    this.tears.draw(art, frameAt(art.timeline, time * TICK_RATE), x, y, this.stance);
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
        pose(assets, head, gesture, NECK + this.shiver, this.drop, stance);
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
    pose(assets, head, BEAST_CLIPS[mood], NECK + this.shiver, this.drop, stance);
  }
}
