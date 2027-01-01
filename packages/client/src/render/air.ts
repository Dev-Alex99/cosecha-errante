import { Container, type Sprite } from 'pixi.js';
import { ARENA_RX, ARENA_RY, TICK_RATE, type BiomeId } from '@ce/shared';
import { dice } from '../art/biomes/painting.ts';
import { frameAt } from '../art/timeline.ts';
import type { Flake } from '../entities/biomes/biome.ts';
import { BIOME_CARDS } from '../entities/biomes/index.ts';
import type { Crossing } from './crossing.ts';
import { addSprite, crisp, show, type Scene } from './layers.ts';

/** The sky is made of pieces of this size, all the same: a big screen shows more of them, and none has fewer flakes. */
export const SKY = { width: 768, height: 432 } as const;
/** How far out of the screen a flake can still be seen. */
const OUT = 24;
/** Of those that blink, how many light the floor: the first ones that are seen. */
const MAX_LIGHTS = 7;
/** The light of a flake moves this many units at once. */
const STEADY = 4;
/** What is left of the pace of the wind for whoever asked for less motion. */
const CALM = 0.03;
/** Around the line of the border, where the flakes of both are mixed. */
const MIXED = 160;

interface Swarm {
  biome: BiomeId;
  flake: Flake;
  /** What never changes of each one: the x and the y where it starts, and how far it is on its way. */
  homes: Float32Array;
  phases: Float32Array;
  /** As many as were needed at once. */
  sprites: Sprite[];
  shown: number;
}

/** What falls, flies and floats, over everything else. */
export class Air {
  /** What it carries away, and what shines by itself. */
  private readonly dull = new Container();
  private readonly sparks = new Container();
  private readonly swarms: Swarm[] = [];
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    scene.layers.air.addChild(this.dull, this.sparks);
  }

  /** Those of a biome that can already be seen. */
  add(biome: BiomeId): void {
    for (const flake of BIOME_CARDS[biome].air) {
      const k = this.swarms.length;
      const homes = new Float32Array(flake.many * 2),
        phases = new Float32Array(flake.many);
      for (let i = 0; i < flake.many; i++) {
        homes.set([dice(i, k, 7) * SKY.width, dice(i, k, 8) * SKY.height], i * 2);
        phases[i] = dice(i, k, 9);
      }
      this.swarms.push({ biome, flake, homes, phases, sprites: [], shown: 0 });
    }
  }

  /** `tint`: what is left of the colour of what does not shine. */
  draw(crossing: Crossing, tint: number, left: number, top: number, w: number, h: number): void {
    const { calm } = this.scene,
      time = this.scene.time * (calm ? CALM : 1);
    if (this.dull.tint !== tint) this.dull.tint = tint;
    // The wind does not always blow the same.
    const t = time + Math.sin(time * 0.43) * 0.7 + Math.sin(time * 1.1) * 0.12;
    for (const swarm of this.swarms) {
      const before = swarm.shown,
        isHere = swarm.biome === crossing.behind || swarm.biome === crossing.ahead;
      swarm.shown = 0;
      if (isHere) this.drawSwarm(swarm, crossing, t, left - OUT, top - OUT, w + OUT * 2, h + OUT * 2);
      // How many are seen changes all the time. To hide one or show it again makes Pixi go over the whole scene.
      for (let i = swarm.shown; i < swarm.sprites.length; i++) {
        if (i < before) swarm.sprites[i].alpha = 0;
        if (!isHere && swarm.sprites[i].visible) swarm.sprites[i].visible = false;
      }
    }
  }

  // Everything is worked out in place: a number with decimals that goes to another function or comes from it is one more
  // object to collect, and here there are hundreds in each frame.
  private drawSwarm(swarm: Swarm, crossing: Crossing, t: number, left: number, top: number, w: number, h: number) {
    const { flake, homes, phases, sprites } = swarm,
      { near, vx, vy, sway, beat, day, night, blinks } = flake;
    const { assets, lights, calm } = this.scene,
      { dark } = lights;
    const time = this.scene.time * (calm ? CALM : 1);
    const { layers, timeline } = assets.clip(flake.clip);
    const frames = layers.body ?? layers.glow,
      ticks = Math.floor(time * TICK_RATE);
    if (!frames) return;
    // The one of the other side of the border does not go past it.
    const { border, crosses } = crossing,
      isBehind = swarm.biome === crossing.behind;
    const light = blinks?.light ?? null,
      count = phases.length * (day + (night - day) * dark);
    let lit = 0;
    for (let i = 0; i < count; i++) {
      const phase = phases[i];
      let alpha = 1;
      if (blinks) {
        const life = Math.sin((time * (0.25 + phase * 0.2) + phase * 7) * Math.PI * 2);
        alpha = Math.max(0, Math.min(1, life * 2.4 + 0.6));
        if (alpha === 0) continue;
      }
      // Less of it where they fight at night: it would hide what comes. What gives light shows it instead.
      const clears = dark > 0 && i % 7 !== 0 && !light;
      const pace = 0.8 + phase * 0.4,
        swing = Math.sin((t * beat + phase) * Math.PI * 2) * sway;
      const frame = frames[timeline.loop ? frameAt(timeline, ticks + i * 7) : Math.floor(phase * frames.length)];
      if (!frame) continue;
      const offX = (homes[i * 2] + t * vx * pace + swing - left * near) % SKY.width,
        offY = (homes[i * 2 + 1] + t * vy * pace + swing * 0.35 - top * near) % SKY.height;
      for (let x = left + offX + (offX < 0 ? SKY.width : 0); x < left + w; x += SKY.width) {
        if (crosses && x + (phase - 0.5) * MIXED > border === isBehind) continue;
        for (let y = top + offY + (offY < 0 ? SKY.height : 0); y < top + h; y += SKY.height) {
          let seen = alpha;
          if (clears) {
            const u = x / ARENA_RX,
              v = y / ARENA_RY,
              inside = (1.12 - Math.sqrt(u * u + v * v)) * 6;
            seen -= dark * Math.max(0, Math.min(1, inside));
            if (seen <= 0) continue;
          }
          const s = (sprites[swarm.shown] ??= crisp(addSprite(blinks ? this.sparks : this.dull, frame.texture)));
          swarm.shown++;
          show(s, frame);
          s.position.set(x, y);
          if (s.alpha !== seen) s.alpha = seen;
          if (!light || lit === MAX_LIGHTS || seen < 0.5) continue;
          lit++;
          // Not at each point it goes through: the grain of the night would boil around it.
          lights.add(Math.round(x / STEADY) * STEADY, Math.round(y / STEADY) * STEADY, light);
        }
      }
    }
  }
}
