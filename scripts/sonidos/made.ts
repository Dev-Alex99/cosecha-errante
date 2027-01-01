import { OF_HER_FURY, OF_HER_RETURN } from '../../packages/client/src/sound/fury.ts';
import { OF_THE_QUEEN } from '../../packages/client/src/sound/queen.ts';
import { OF_THE_ENTRANCE, OF_THE_HILL } from '../../packages/client/src/sound/entrance.ts';
import { OF_THE_RESCOLDO } from '../../packages/client/src/sound/rescoldo.ts';
import { OF_THE_HUNGER } from '../../packages/client/src/sound/hunger.ts';
import { OF_THE_TREE } from '../../packages/client/src/sound/tree.ts';
import { OF_ONION } from '../../packages/client/src/sound/onion.ts';
import { OF_THE_VILLAGE } from '../../packages/client/src/sound/village.ts';
import { OF_THE_GUIDE } from '../../packages/client/src/sound/lesson.ts';
import type { Recipes } from '../../packages/client/src/sound/recipe.ts';
import { RECIPES } from '../../packages/client/src/sound/synth.ts';

/** Every sound that the game makes, wherever its code arrives. */
export const MADE: Recipes = {
  ...RECIPES,
  ...OF_THE_QUEEN,
  ...OF_HER_FURY,
  ...OF_HER_RETURN,
  ...OF_THE_ENTRANCE,
  ...OF_THE_HILL,
  ...OF_THE_RESCOLDO,
  ...OF_THE_HUNGER,
  ...OF_THE_VILLAGE,
  ...OF_THE_TREE,
  ...OF_ONION,
  ...OF_THE_GUIDE,
};
