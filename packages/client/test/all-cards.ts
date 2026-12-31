import { THE_RESCOLDO } from '../src/entities/enemies/ember-colossus.ts';
import { THE_LAST_QUEEN } from '../src/entities/enemies/last-queen.ts';
import { THE_QUEEN } from '../src/entities/enemies/nest-queen.ts';
import { THE_WHITE_HUNGER } from '../src/entities/enemies/white-hunger.ts';
import { addCards } from '../src/entities/index.ts';

// Those of the bosses too, which in the game arrive with their part of the code: the tests of the client and the scripts
// find all of them.
for (const cards of [THE_QUEEN, THE_LAST_QUEEN, THE_RESCOLDO, THE_WHITE_HUNGER]) addCards(cards);
