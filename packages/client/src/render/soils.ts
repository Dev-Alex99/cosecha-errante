import type { Sprite } from 'pixi.js';
import { PLOTS, PLOTS_OPEN } from '@ce/shared';
import { SOIL } from '../entities/land.ts';
import { addSprite, crisp, type Scene } from './layers.ts';

/**
 * The earth of each plot, with nothing in it: it is also seen from the menu, where there are as many as when a
 * game starts for one. `Farm` waters it.
 */
export const soilsOf = ({ assets, layers }: Pick<Scene, 'assets' | 'layers'>): Sprite[] =>
  PLOTS.map(({ x, y }, i) => {
    const soil = crisp(addSprite(layers.soil, assets.sprite(SOIL.dry)));
    soil.position.set(x, y);
    soil.visible = i < PLOTS_OPEN[0];
    return soil;
  });
