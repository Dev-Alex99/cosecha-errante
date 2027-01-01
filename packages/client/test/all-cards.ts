import { THE_ONION } from '../src/entities/enemies/awakened-onion.ts';
import { THE_TURNIP } from '../src/entities/enemies/awakened-turnip.ts';
import { THE_RESCOLDO } from '../src/entities/enemies/ember-colossus.ts';
import { THE_WHITE_HUNGER } from '../src/entities/enemies/white-hunger.ts';
import { THE_OAK } from '../src/entities/oak-stone.ts';
import { addCards } from '../src/entities/index.ts';
import * as queen from '../src/parts/queen.ts';

// Those of the bosses and of the crops that not everybody carries too, which in the game arrive with their part of the code: the tests of the client and the scripts
// find all of them.
for (const cards of [...queen.cards, THE_RESCOLDO, THE_WHITE_HUNGER, THE_ONION, THE_TURNIP, THE_OAK]) addCards(cards);
