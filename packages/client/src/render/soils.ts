import type { Sprite } from 'pixi.js';
import { PLOTS } from '@ce/shared';
import { SOIL } from '../entities/land.ts';
import { addSprite, crisp, type Scene } from './layers.ts';

/** The earth of each plot, with nothing in it: it is also seen from the menu. `Farm` waters it. */
export const soilsOf = ({ assets, layers }: Pick<Scene, 'assets' | 'layers'>): Sprite[] =>
  PLOTS.map(({ x, y }) => {
    const soil = crisp(addSprite(layers.soil, assets.sprite(SOIL.dry)));
    soil.position.set(x, y);
    return soil;
  });
