import type { TextureSource } from 'pixi.js';
import { clipsOf, type ClipArt } from '../src/art/atlas.ts';
import awakened from '../src/art/packed/awakened.json' with { type: 'json' };
import boss from '../src/art/packed/boss.json' with { type: 'json' };
import ember from '../src/art/packed/ember.json' with { type: 'json' };
import molten from '../src/art/packed/molten.json' with { type: 'json' };
import day from '../src/art/packed/day.json' with { type: 'json' };
import forest from '../src/art/packed/forest.json' with { type: 'json' };
import blizzard from '../src/art/packed/blizzard.json' with { type: 'json' };
import famine from '../src/art/packed/famine.json' with { type: 'json' };
import hunger from '../src/art/packed/hunger.json' with { type: 'json' };
import ice from '../src/art/packed/ice.json' with { type: 'json' };
import night from '../src/art/packed/night.json' with { type: 'json' };
import onion from '../src/art/packed/onion.json' with { type: 'json' };
import pass from '../src/art/packed/pass.json' with { type: 'json' };
import turns from '../src/art/packed/turns.json' with { type: 'json' };
import freed from '../src/art/packed/freed.json' with { type: 'json' };
import comeback from '../src/art/packed/return.json' with { type: 'json' };
import feast from '../src/art/packed/feast.json' with { type: 'json' };
import revenge from '../src/art/packed/revenge.json' with { type: 'json' };
import fury from '../src/art/packed/fury.json' with { type: 'json' };
import farewell from '../src/art/packed/farewell.json' with { type: 'json' };
import entrance from '../src/art/packed/entrance.json' with { type: 'json' };
import vistas from '../src/art/packed/vistas.json' with { type: 'json' };
import start from '../src/art/packed/start.json' with { type: 'json' };
import village from '../src/art/packed/village.json' with { type: 'json' };
import volcano from '../src/art/packed/volcano.json' with { type: 'json' };
import waking from '../src/art/packed/waking.json' with { type: 'json' };
import crafts from '../src/art/packed/crafts.json' with { type: 'json' };
import guests from '../src/art/packed/guests.json' with { type: 'json' };
import type { PackName } from '../src/art/drawing.ts';
import type { Written } from '../src/art/sheet.ts';
import './all-cards.ts';

export const PACKED: Readonly<Record<PackName, Written>> = {
  start,
  day,
  waking,
  awakened,
  night,
  onion,
  pass,
  boss,
  ember,
  molten,
  hunger,
  blizzard,
  famine,
  village,
  turns,
  freed,
  return: comeback,
  feast,
  revenge,
  fury,
  farewell,
  entrance,
  vistas,
  forest,
  volcano,
  ice,
  crafts,
  guests,
};

/** Every clip of the game, as when all the packs have arrived. */
export const packedClips = (source: TextureSource): Map<string, ClipArt> =>
  new Map(Object.values(PACKED).flatMap((written) => [...clipsOf(source, written)]));
