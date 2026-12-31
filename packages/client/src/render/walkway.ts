import { Sprite, type Container } from 'pixi.js';
import type { Frame } from '../art/atlas.ts';
import { WALKWAY } from '../entities/buildings.ts';
import { lantern } from '../entities/land.ts';
import { play } from '../sound/audio.ts';
import { pose, type Stance } from './clips.ts';
import { Figure } from './figure.ts';
import { crisp, type Scene } from './layers.ts';
import { cut } from './raising.ts';

interface Strip {
  sprite: Sprite;
  /** Boards that have to be there before it comes, from the shell, and how far under its place it starts. */
  after: number;
  rises: number;
}

/**
 * The way to the village: when the beast lies down two of its roots grow up to the gate, and the boards come over them one
 * after another. When it gets up, it takes it back.
 */
export class Walkway {
  /** Boards that are in their place, with decimals. */
  private laid = 0;
  private strips: Strip[] = [];
  /** The drawings they were cut from. */
  private boards: Frame | null = null;
  private roots: Frame | null = null;
  private readonly lamps: readonly Figure[];
  private readonly scene: Scene;
  private readonly land: Container;

  /** In `land`: what is beyond the shell goes under the head of the beast. */
  constructor(scene: Scene, land: Container) {
    this.scene = scene;
    this.land = land;
    this.lamps = WALKWAY.lamps.map(() => new Figure(scene.layers, scene.assets.sprite('px')));
  }

  hide(): void {
    this.laid = 0;
    for (const { sprite } of this.strips) sprite.visible = false;
    for (const lamp of this.lamps) lamp.hide();
  }

  /** `lies`: the beast is down beside the village. `lit`: how much its lamps shine, from 0 to 1. */
  draw(dt: number, lies: boolean, lit: number, stance: Stance, anew: boolean): void {
    const { scene } = this,
      { boards, seconds, every, at, lamps } = WALKWAY,
      all = Math.ceil(boards.count + RISES),
      before = this.laid;
    if (before === 0 && !lies) return;
    this.cutAll();
    const step = anew || scene.calm ? all : (dt * all) / seconds;
    this.laid = Math.max(0, Math.min(all, before + (lies ? step : -step)));
    for (const { sprite, after, rises } of this.strips) {
      const left = 1 - Math.max(0, Math.min(1, (this.laid - after) / RISES));
      sprite.visible = left < 1;
      sprite.y = at.y + Math.round(left * left * rises);
    }
    const last = Math.floor(this.laid);
    if (!anew && this.laid > before && last > Math.floor(before) && last % every === 0 && last < boards.count) {
      const x = at.x + last * boards.wide;
      scene.fx.puff(x, WALKWAY.y + 12, WALKWAY.dust, 5, 40, -18);
      play(WALKWAY.sound, { x, y: WALKWAY.y });
    }
    for (let i = 0; i < lamps.length; i++) {
      const { x, y } = lamps[i];
      if ((x - at.x) / boards.wide + RISES > this.laid) {
        this.lamps[i].hide();
        continue;
      }
      pose(scene.assets, this.lamps[i], lit > 0 ? lantern.clips.lit : lantern.clips.out, x, y, stance);
      this.lamps[i].depth = y;
      if (lit > 0) scene.lights.add(x, y, lantern.light, 1, lit);
    }
  }

  /** Again only when one of the two drawings arrives. */
  private cutAll(): void {
    const { assets, layers } = this.scene,
      { clips, boards: size, at } = WALKWAY;
    const roots = assets.clip(clips.roots).layers.body?.[0] ?? null,
      boards = assets.clip(clips.boards).layers.body?.[0] ?? null;
    if (roots === this.roots && boards === this.boards) return;
    this.roots = roots;
    this.boards = boards;
    for (const { sprite } of this.strips) sprite.destroy({ texture: true });
    this.strips = [];
    // The roots go over the boards, and before them.
    for (const [frame, ahead, rises] of [
      [boards, 0, 9],
      [roots, 5, 3],
    ] as const)
      for (let i = 0; frame && i < size.count; i++) {
        const part = cut(frame, i * size.wide, 0, size.wide, size.long);
        if (!part) continue;
        const x = at.x + i * size.wide;
        const sprite = crisp(new Sprite(part.texture));
        sprite.anchor.set(part.ax, part.ay);
        sprite.x = at.x;
        sprite.visible = false;
        (x < WALKWAY.edge ? layers.soil : this.land).addChild(sprite);
        this.strips.push({ sprite, after: Math.max(0, i - ahead), rises });
      }
  }
}
/** Boards that are still coming up at once. */
const RISES = 4;
