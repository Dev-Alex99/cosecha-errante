import type { Container, Sprite } from 'pixi.js';
import { TICK_RATE } from '@ce/shared';
import { SIDE, backAt } from '../art/entrance/profile.ts';
import { lengthOf } from '../art/timeline.ts';
import { chance, mix } from './curves.ts';
import type { Kit } from './kit.ts';
import { LEGS, LIES, NECK, fallsAt, lift } from './poise.ts';
import { CUTS, MOMENTS, type Shot } from './script.ts';

// What gets loose when the beast moves: earth, dust and the birds that lived on it.

const CLODS = 72,
  PUFFS = 22,
  BIRDS = 11;
/** Seconds after which the same clod falls again from another place. */
const RUNS = 0.95;
/** How far under the top of the stone each of the first birds sits. */
const PERCHES = [6, 0, 5, 22];

export class Loose {
  private readonly clods: Sprite[];
  private readonly puffs: Sprite[];
  private readonly birds: Sprite[];
  private readonly kit: Kit;
  /** How many clouds of dust this frame has. */
  private used = 0;

  constructor(kit: Kit, parent: Container) {
    this.kit = kit;
    this.puffs = kit.many(PUFFS, parent);
    this.clods = kit.many(CLODS, parent);
    this.birds = kit.many(BIRDS, parent);
  }

  begin(): void {
    this.used = 0;
  }
  /** After it has got up there is only what its steps raise. */
  rest(): void {
    for (const s of this.clods) s.visible = false;
    while (this.used < PUFFS) this.puffs[this.used++].visible = false;
  }

  puff(x: number, y: number, ticks: number, tint: number): void {
    if (this.used === PUFFS) return;
    const { kit } = this,
      s = this.puffs[this.used++],
      art = kit.assets.clip('smoke.earth');
    kit.wear(s, ticks >= 0 && ticks < lengthOf(art.timeline) ? kit.at(art, ticks) : null);
    s.position.set(Math.round(x), y);
    s.tint = tint;
  }

  /** Where the leg lands, where each piece of the slope does, and where it all does. */
  raise(time: number, dust: number): void {
    const { slams, stands } = MOMENTS;
    for (let i = 0; this.used < PUFFS; i++) {
      const again = i >= 5 && time > stands;
      const x = again
          ? LEGS[i % 4].x + (chance(i, 5) - 0.4) * 90
          : i < 5
            ? 210 + i * 16
            : -300 + (i - 5) * 35 + chance(i, 5) * 20,
        from = again ? stands + chance(i, 9) * 0.2 : i < 5 ? slams + i * 0.03 : fallsAt(x) + 0.35;
      this.puff(x, 4 + chance(i, 6) * 10, (time - from) * TICK_RATE, dust);
    }
  }

  throwEarth(time: number): void {
    const sizes = this.kit.assets.clip('earth.clod').layers.body;
    for (let i = 0; i < CLODS; i++) {
      const s = this.clods[i],
        byLeg = i < 16;
      const spread = (i - 16) / (CLODS - 16);
      let from = byLeg
        ? i < 9
          ? MOMENTS.breaksOut + chance(i, 2) * 0.14
          : MOMENTS.slams
        : fallsAt(-310 + spread * 620) + chance(i, 2) * 0.7;
      // What is left of the earth runs down from its edge, again and again, until it stands. Its call shakes off the rest.
      const turn = byLeg ? 0 : Math.max(0, Math.floor((time - from) / RUNS));
      from += turn * RUNS;
      const comes = turn === 0 || from < MOMENTS.stands + 0.1 || (from > MOMENTS.calls && from < MOMENTS.calls + 1.3);
      const one = i + turn * CLODS,
        x = byLeg ? 196 + chance(i, 1) * 70 : -310 + spread * 620 + chance(one, 1) * 24,
        since = time - from;
      const up = byLeg ? 90 + chance(i, 3) * 130 : 10,
        aside = byLeg ? (chance(i, 4) - 0.4) * 190 : (chance(one, 4) - 0.5) * 24;
      const starts = byLeg ? -4 : SIDE.rim - 14 - mix(lift(false, from), lift(true, from), spread),
        y = starts - up * since + 260 * since * since;
      const size = Math.floor(chance(one, 7) * 4),
        seen = comes && since >= 0 && y < 8 + chance(one, 8) * 40;
      this.kit.wear(s, seen ? (sizes?.[size] ?? null) : null);
      s.position.set(Math.round(x + aside * since), Math.round(y));
    }
  }

  drawBirds(shot: Shot, time: number): void {
    const { kit } = this;
    const sits = kit.assets.clip('bird.perch'),
      flies = kit.assets.clip('bird.fly');
    for (let i = 0; i < BIRDS; i++) {
      const s = this.birds[i],
        onHead = i < 4;
      // On the stone, and over the crest. The rest come from where nobody looks.
      const x0 = onHead ? NECK.x + 14 + i * 27 + chance(i, 1) * 8 : -240 + i * 40,
        y0 = onHead ? -114 + PERCHES[i] : -LIES - backAt(x0) + 2;
      const since = time - (onHead ? MOMENTS.flies + i * 0.09 : MOMENTS.heaves + 0.2 + chance(i, 2) * 0.5);
      const walks = time >= CUTS.forest && shot !== 'hill';
      kit.wear(
        s,
        walks ? null : since < 0 ? kit.at(sits, time * TICK_RATE + i * 17) : kit.at(flies, time * TICK_RATE + i),
      );
      const t = Math.max(0, since),
        side = i % 3 === 0 ? 1 : -1;
      s.scale.x = since < 0 ? (i % 2 ? 1 : -1) : side;
      s.position.set(
        Math.round(x0 + side * (60 + chance(i, 3) * 90) * t),
        Math.round(y0 - (70 + chance(i, 4) * 60) * t - Math.sin(t * 9 + i) * 3),
      );
    }
  }
}
