import { THE_ONION } from '../src/entities/enemies/awakened-onion.ts';
import { THE_RESCOLDO } from '../src/entities/enemies/ember-colossus.ts';
import { THE_WHITE_HUNGER } from '../src/entities/enemies/white-hunger.ts';
import { CRAFTED } from '../src/entities/crafted-shots.ts';
import { addCards } from '../src/entities/index.ts';
import * as queen from '../src/parts/queen.ts';

// Those of the bosses and of the onion too, which in the game arrive with their part of the code: the tests of the client and the scripts
// find all of them.
for (const cards of [...queen.cards, THE_RESCOLDO, THE_WHITE_HUNGER, THE_ONION, CRAFTED]) addCards(cards);
