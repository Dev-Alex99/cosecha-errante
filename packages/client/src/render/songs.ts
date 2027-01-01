import type { Sprite } from 'pixi.js';
import { Deed, SONG, type PlayerView } from '@ce/shared';
import { ROUND } from '../entities/song.ts';
import { addSprite, crisp, type Scene } from './layers.ts';
import { bodyAt, createBody, lerp, playerOf, type FrameData } from './moment.ts';

/** The circle of notes around each one who sings. */
class Round {
  /** From 0 to 1, how much of it is seen. */
  part = 0;
  x = 0;
  y = 0;
  private readonly notes: readonly Sprite[];
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.notes = Array.from({ length: ROUND.count }, () =>
      crisp(addSprite(scene.layers.emit, scene.assets.sprite('px'))),
    );
  }

  draw(sings: boolean, dt: number): void {
    this.part = Math.min(1, Math.max(0, this.part + (sings ? dt : -dt) / ROUND.fades));
    const { notes, x, y, part } = this,
      { assets, lights, calm, time } = this.scene;
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i];
      note.visible = part > 0;
      if (part === 0) continue;
      const turn = i / notes.length + (calm ? 0 : time / ROUND.turn),
        angle = turn * Math.PI * 2,
        up = calm ? 0 : Math.sin((time / ROUND.sway.every + i * 0.29) * Math.PI * 2) * ROUND.sway.reach;
      note.texture = assets.sprite(ROUND.notes[i % ROUND.notes.length]);
      note.position.set(x + Math.cos(angle) * SONG.radius, y + Math.sin(angle) * SONG.radius + up);
      note.alpha = part * ROUND.alpha;
    }
    if (part > 0) lights.add(x, y, ROUND.light, 1, part);
  }
}

/** As far as each song is heard. It comes in its own part of the code. */
export class Songs {
  private readonly rounds: Round[] = [];
  private readonly body = createBody();
  private readonly scene: Scene;
  private last = 0;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  private sings(f: FrameData, p: PlayerView): boolean {
    const { deed, moving, downed, absent } = bodyAt(f, p, this.body);
    return deed.deed === Deed.Sing && !moving && !downed && !absent;
  }

  draw(f: FrameData): void {
    const { a, b, t, me } = f,
      { time } = this.scene,
      dt = time - this.last;
    this.last = time;
    for (let i = 0; i < this.rounds.length; i++) if (!playerOf(b, i)) this.rounds[i]?.draw(false, dt);
    for (const p of b.players) {
      const sings = this.sings(f, p);
      if (!sings && !this.rounds[p.id]) continue;
      const round = (this.rounds[p.id] ??= new Round(this.scene));
      // The notes stay where the song was.
      if (sings) {
        const o = playerOf(a, p.id) ?? p;
        round.x = p.id === me ? f.x : lerp(o.x, p.x, t);
        round.y = p.id === me ? f.y : lerp(o.y, p.y, t);
      }
      round.draw(sings, dt);
    }
  }
}
