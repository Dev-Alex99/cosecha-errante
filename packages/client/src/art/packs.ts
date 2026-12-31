import { download, type Asking } from '../download.ts';
import type { PackName } from './drawing.ts';
import type awakened from './packed/awakened.json' with { type: 'json' };
import type boss from './packed/boss.json' with { type: 'json' };
import type day from './packed/day.json' with { type: 'json' };
import type ember from './packed/ember.json' with { type: 'json' };
import type forest from './packed/forest.json' with { type: 'json' };
import type blizzard from './packed/blizzard.json' with { type: 'json' };
import type famine from './packed/famine.json' with { type: 'json' };
import type hunger from './packed/hunger.json' with { type: 'json' };
import type ice from './packed/ice.json' with { type: 'json' };
import type molten from './packed/molten.json' with { type: 'json' };
import type night from './packed/night.json' with { type: 'json' };
import type pass from './packed/pass.json' with { type: 'json' };
import type start from './packed/start.json' with { type: 'json' };
import type village from './packed/village.json' with { type: 'json' };
import type waking from './packed/waking.json' with { type: 'json' };
import type volcano from './packed/volcano.json' with { type: 'json' };
import type { Written } from './sheet.ts';

/** Only their names are known beforehand. Their times and places travel with each pack, next to its picture. */
interface Packed {
  start: typeof start;
  day: typeof day;
  waking: typeof waking;
  awakened: typeof awakened;
  night: typeof night;
  pass: typeof pass;
  boss: typeof boss;
  ember: typeof ember;
  molten: typeof molten;
  hunger: typeof hunger;
  blizzard: typeof blizzard;
  famine: typeof famine;
  village: typeof village;
  forest: typeof forest;
  volcano: typeof volcano;
  ice: typeof ice;
}

/** Those of drawings/. A new one appears here once `pnpm arte` has packed it. */
export type ClipName = { [Name in PackName]: keyof Packed[Name]['clips'] & string }[PackName];

/** Those of the first pack, which is here before anything is drawn. */
export type StartClip = keyof (typeof start)['clips'];

/** The drawings that travel together: see `PACKS`. */
export interface Pack {
  written: Written;
  sheet: HTMLImageElement;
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
  // An image element gives a damaged picture for good, and it is the graphics card that refuses it later. This does not.
  (await createImageBitmap(picture)).close();
  const sheet = new Image();
  sheet.src = URL.createObjectURL(picture);
  try {
    // Away from the thread of the game, which goes on meanwhile.
    await sheet.decode();
  } finally {
    URL.revokeObjectURL(sheet.src);
  }
  return { written, sheet };
}
