import type { TextureSource } from 'pixi.js';
import { BIOMES, isLastStretch, waiting } from '@ce/shared';
import type { LaterPack, PackName } from '../art/drawing.ts';
import { OF_EACH_BOSS } from '../coming.ts';
import type { FrameData } from './moment.ts';

/** Seconds that they stay once nobody needs them: whoever fell may still be on the screen. */
export const LINGERS = 14;

const OF_BOSSES: readonly LaterPack[] = Object.values(OF_EACH_BOSS).flatMap(({ drawings }) => drawings);

interface Means {
  /** What is in the graphics card. */
  sources: Map<PackName, TextureSource>;
  drop: (source: TextureSource) => void;
  /** From then on it is one more that has not arrived. `coming.ts` says when it is asked for again. */
  forget: (name: LaterPack) => void;
}

/** Lets go the drawings of the bosses that the beast has left behind: in the graphics card, each one is several megabytes. */
export class Behind {
  private readonly means: Means;
  /** The last time that each one was needed, for those that are here. */
  private readonly needed = new Map<LaterPack, number>();
  private place = '';
  private here: readonly LaterPack[] = [];

  constructor(means: Means) {
    this.means = means;
  }

  /** In every frame of a game. */
  step(time: number, { biome, stretch }: Pick<FrameData, 'biome' | 'stretch'>): void {
    const { sources, drop, forget } = this.means,
      place = `${biome} ${stretch}`;
    if (place !== this.place) {
      this.place = place;
      this.here = waiting(BIOMES[biome].boss, isLastStretch({ stretch })).flatMap(
        (boss) => OF_EACH_BOSS[boss].drawings,
      );
    }
    for (const name of OF_BOSSES) {
      const source = sources.get(name);
      if (!source) continue;
      const last = this.here.includes(name) ? time : (this.needed.get(name) ?? time);
      this.needed.set(name, last);
      if (time - last <= LINGERS) continue;
      drop(source);
      sources.delete(name);
      this.needed.delete(name);
      forget(name);
    }
  }
}
