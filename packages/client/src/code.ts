import { Later, download, type Asking } from './download.ts';

/**
 * The code that the menu and the first seconds of a game can do without, in the order in which it is asked for: each part
 * is a file of parts/, which says what goes in it. That of whoever has drawings of their own has the name of their pack.
 * Nobody waits for any of them: what each one gives is not there until it arrives.
 */
const CODE = {
  sound: () => import('./parts/sound.ts'),
  letters: () => import('./parts/letters.ts'),
  lands: () => import('./parts/lands.ts'),
  waking: () => import('./parts/waking.ts'),
  pass: () => import('./parts/pass.ts'),
  boss: () => import('./parts/boss.ts'),
};
export type CodeName = keyof typeof CODE;
/** What each part gives. */
export type Code = { [Name in CodeName]: Awaited<ReturnType<(typeof CODE)[Name]>> };

const CODE_NAMES = Object.keys(CODE) as CodeName[];

/** Where its files are, first its own. None with `pnpm dev`: only a build knows. See scripts/build/parts.ts. */
const placesOf = (name: CodeName): string[] =>
  (document.querySelector<HTMLMetaElement>(`meta[name="part:${name}"]`)?.content ?? '')
    .split(' ')
    .filter(Boolean)
    .map((path) => new URL(path, document.baseURI).href);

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
  await Promise.all(places.map(async (place) => (await download(place, how)).arrayBuffer()));
  return how.again ? (import(/* @vite-ignore */ places[0]) as Promise<Code[Name]>) : load();
}

/** Brings the parts when they are wanted, and gives each one to whoever was waiting for it. */
export function codeLater(give: { readonly [Name in CodeName]: (code: Code[Name]) => void }): Later<CodeName> {
  const bring = async <Name extends CodeName>(name: Name, how: Asking): Promise<void> =>
    give[name](await loadCode(name, how));
  return new Later(CODE_NAMES, bring);
}
