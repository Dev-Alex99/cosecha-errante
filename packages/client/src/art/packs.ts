import { download, type Asking } from '../download.ts';
import type { PackName } from './drawing.ts';
import type awakened from './packed/awakened.json' with { type: 'json' };
import type boss from './packed/boss.json' with { type: 'json' };
import type crafts from './packed/crafts.json' with { type: 'json' };
import type guests from './packed/guests.json' with { type: 'json' };
import type day from './packed/day.json' with { type: 'json' };
import type ember from './packed/ember.json' with { type: 'json' };
import type forest from './packed/forest.json' with { type: 'json' };
import type blizzard from './packed/blizzard.json' with { type: 'json' };
import type famine from './packed/famine.json' with { type: 'json' };
import type hunger from './packed/hunger.json' with { type: 'json' };
import type ice from './packed/ice.json' with { type: 'json' };
import type molten from './packed/molten.json' with { type: 'json' };
import type night from './packed/night.json' with { type: 'json' };
import type onion from './packed/onion.json' with { type: 'json' };
import type pass from './packed/pass.json' with { type: 'json' };
import type start from './packed/start.json' with { type: 'json' };
import type village from './packed/village.json' with { type: 'json' };
import type waking from './packed/waking.json' with { type: 'json' };
import type volcano from './packed/volcano.json' with { type: 'json' };
import type farewell from './packed/farewell.json' with { type: 'json' };
import type freed from './packed/freed.json' with { type: 'json' };
import type comeback from './packed/return.json' with { type: 'json' };
import type revenge from './packed/revenge.json' with { type: 'json' };
import type feast from './packed/feast.json' with { type: 'json' };
import type fury from './packed/fury.json' with { type: 'json' };
import type entrance from './packed/entrance.json' with { type: 'json' };
import type vistas from './packed/vistas.json' with { type: 'json' };
import type turns from './packed/turns.json' with { type: 'json' };
import type { Written } from './sheet.ts';

/** Only their names are known beforehand. Their times and places travel with each pack, next to its picture. */
interface Packed {
  start: typeof start;
  day: typeof day;
  waking: typeof waking;
  awakened: typeof awakened;
  night: typeof night;
  onion: typeof onion;
  pass: typeof pass;
  boss: typeof boss;
  ember: typeof ember;
  molten: typeof molten;
  hunger: typeof hunger;
  blizzard: typeof blizzard;
  famine: typeof famine;
  village: typeof village;
  turns: typeof turns;
  freed: typeof freed;
  return: typeof comeback;
  feast: typeof feast;
  revenge: typeof revenge;
  fury: typeof fury;
  farewell: typeof farewell;
  entrance: typeof entrance;
  vistas: typeof vistas;
  forest: typeof forest;
  volcano: typeof volcano;
  ice: typeof ice;
  crafts: typeof crafts;
  guests: typeof guests;
}

/** Those of drawings/. A new one appears here once `pnpm arte` has packed it. */
export type ClipName = { [Name in PackName]: keyof Packed[Name]['clips'] & string }[PackName];

/** Those of the first pack, which is here before anything is drawn. */
export type StartClip = keyof (typeof start)['clips'];

/** The drawings that travel together: see `PACKS`. */
export interface Pack {
  written: Written;
  sheet: ImageBitmap;
}

/** What is written of it, and its picture. */
const filesOf = (name: PackName): readonly [string, string] => [
  new URL(`./packed/${name}.json`, import.meta.url).href,
  new URL(`./packed/${name}.webp`, import.meta.url).href,
];

/** Only leaves its files in the browser, which gives them later even if the server no longer has them. */
export async function keepPack(name: PackName, how: Asking = {}): Promise<void> {
  await Promise.all(filesOf(name).map((url) => download(url, how).then((r) => r.arrayBuffer())));
}

export async function loadPack(name: PackName, how: Asking = {}): Promise<Pack> {
  const [words, sheetUrl] = filesOf(name);
  const [written, picture] = await Promise.all([
    download(words, how).then((r) => r.json() as Promise<Written>),
    download(sheetUrl, how).then((r) => r.blob()),
  ]);
  // Away from the thread of the game, which goes on meanwhile, and as the graphics card wants it: an image element would
  // be decoded again there, with the game stopped. It also refuses a damaged picture, which the element gives for good.
  const sheet = await createImageBitmap(picture, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
  return { written, sheet };
}
