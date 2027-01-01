import { CODE_NAMES, type CodeName } from './coming.ts';
import { Later, PATIENCE, download, type Asking } from './download.ts';

/**
 * The code that the menu can do without: each part is a file of parts/, which says what goes in it. That of whoever has
 * drawings of their own has the name of their pack. Nobody plays without the first one, nor alone without the second: see
 * main.ts. For the rest nobody waits: coming.ts says when each one is asked for, and what it gives is not there until it
 * arrives.
 */
const CODE = {
  play: () => import('./parts/play.ts'),
  solo: () => import('./parts/solo.ts'),
  outlines: () => import('./parts/outlines.ts'),
  sound: () => import('./parts/sound.ts'),
  choices: () => import('./parts/choices.ts'),
  cards: () => import('./parts/cards.ts'),
  letters: () => import('./parts/letters.ts'),
  map: () => import('./parts/map.ts'),
  yard: () => import('./parts/yard.ts'),
  room: () => import('./parts/room.ts'),
  pages: () => import('./parts/pages.ts'),
  end: () => import('./parts/end.ts'),
  seeds: () => import('./parts/seeds.ts'),
  lands: () => import('./parts/lands.ts'),
  waking: () => import('./parts/waking.ts'),
  guide: () => import('./parts/guide.ts'),
  pass: () => import('./parts/pass.ts'),
  onion: () => import('./parts/onion.ts'),
  boss: () => import('./parts/boss.ts'),
  bane: () => import('./parts/bane.ts'),
  queen: () => import('./parts/queen.ts'),
  fury: () => import('./parts/fury.ts'),
  ember: () => import('./parts/ember.ts'),
  hunger: () => import('./parts/hunger.ts'),
  village: () => import('./parts/village.ts'),
  vigil: () => import('./parts/vigil.ts'),
  eye: () => import('./parts/eye.ts'),
  gear: () => import('./parts/gear.ts'),
  crafts: () => import('./parts/crafts.ts'),
  guests: () => import('./parts/guests.ts'),
  honours: () => import('./parts/honours.ts'),
  who: () => import('./parts/who.ts'),
  entrance: () => import('./parts/entrance.ts'),
  twilight: () => import('./parts/twilight.ts'),
  epilogue: () => import('./parts/epilogue.ts'),
  gamepad: () => import('./parts/gamepad.ts'),
  touch: () => import('./parts/touch.ts'),
} satisfies Record<CodeName, () => Promise<unknown>>;
/** What each part gives. */
export type Code = { [Name in CodeName]: Awaited<ReturnType<(typeof CODE)[Name]>> };

/** Where its files are, first its own. None with `pnpm dev`: only a build knows. See scripts/build/parts.ts. */
const placesOf = (name: CodeName): string[] =>
  (document.querySelector<HTMLMetaElement>(`meta[name="part:${name}"]`)?.content ?? '')
    .split(' ')
    .filter(Boolean)
    .map((path) => new URL(path, document.baseURI).href);

/** By its address, each file that is here or on its way, and what gives it up. Several parts can share one. */
const files = new Map<string, { arrives: Promise<unknown>; stop: () => void }>();
/** Once for everybody. One that fails is forgotten, so that whoever wants it next asks for it again. */
function bring(place: string, { signal, again }: Asking): Promise<unknown> {
  let file = files.get(place);
  if (!file) {
    const asking = new AbortController();
    const arrives = download(place, { signal: asking.signal, again }).then((answer) => answer.arrayBuffer());
    file = { arrives, stop: () => asking.abort() };
    files.set(place, file);
    arrives.catch(() => files.delete(place));
  }
  if (signal) {
    const { arrives, stop } = file;
    signal.addEventListener('abort', stop);
    // Nothing is left waiting for a moment that no longer matters.
    const leave = (): void => signal.removeEventListener('abort', stop);
    void arrives.then(leave, leave);
  }
  return file.arrives;
}
/** The files of that part start to travel now. Whoever waits for it will be told how it went. */
export function askEarly(name: CodeName): void {
  for (const place of placesOf(name)) void bring(place, { signal: AbortSignal.timeout(PATIENCE) });
}
/** The same, for a part that nobody needs yet: it is not run. */
export async function keepCode(name: CodeName, how: Asking): Promise<void> {
  await Promise.all(placesOf(name).map((place) => bring(place, how)));
}

/**
 * The browser would wait for a module for ever, does not say why one has not come and, in some of them, never asks again
 * for one that failed. So it is brought as any other file, and then it is already here.
 */
async function loadCode<Name extends CodeName>(name: Name, how: Asking): Promise<Code[Name]> {
  const load = CODE[name] as () => Promise<Code[Name]>;
  const places = placesOf(name);
  if (places.length === 0) return load();
  // The one that came wrong has kept its address.
  if (how.again) places[0] += `?${Date.now()}`;
  await Promise.all(places.map((place) => bring(place, how)));
  try {
    return await (how.again ? (import(/* @vite-ignore */ places[0]) as Promise<Code[Name]>) : load());
  } catch (cause) {
    // Something came that was not the code, and nobody says which of them it was.
    for (const place of places) files.delete(place);
    throw cause;
  }
}

/** Brings those parts when they are wanted, and gives each one to whoever was waiting for it. */
export function codeLater<Name extends CodeName>(give: {
  readonly [One in Name]: (code: Code[One]) => void | Promise<void>;
}): Later<Name> {
  const take = async <One extends Name>(name: One, how: Asking): Promise<void> => give[name](await loadCode(name, how));
  return new Later(
    CODE_NAMES.filter((name): name is Name => name in give),
    take,
  );
}
