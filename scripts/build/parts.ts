import { basename, join, relative, resolve, sep } from 'node:path';
import type { Plugin, Rolldown } from 'vite';

const isChunk = (one: Rolldown.OutputAsset | Rolldown.OutputChunk): one is Rolldown.OutputChunk => one.type === 'chunk';

/**
 * Vite puts a loader of its own around each part, which asks for its files before: code.ts already brings them all, tries
 * again and knows when the server no longer has them. It was 1 kB before anybody could play.
 */
const LOADER = '\0vite/preload-helper.js';
/** The second one is for whoever takes only some things of a part. If Vite wants another, the build stops. */
const ONLY_LOADS = `
  export const __vitePreload = (load) => load();
  export const __vitePreloadThunk = (load) => load().then((take) => take?.());`;
/** Something that is in the one of Vite, and in no other place. */
const OF_THE_LOADER = 'vite:preloadError';

const chunksOf = (bundle: Rolldown.OutputBundle): Map<string, Rolldown.OutputChunk> =>
  new Map(
    Object.values(bundle)
      .filter(isChunk)
      .map((chunk) => [chunk.fileName, chunk]),
  );

/** Those that arrive with these, themselves included. */
function closure(from: readonly string[], chunks: ReadonlyMap<string, Rolldown.OutputChunk>): Set<string> {
  const all = new Set(from);
  // A set also goes through what is added meanwhile.
  for (const name of all) for (const next of chunks.get(name)?.imports ?? []) all.add(next);
  return all;
}

/**
 * The code of the game that travels apart: a file of `src/parts/` for each part. It writes in the page where each one is,
 * for `loadCode` (code.ts), and stops the build if something that a part names arrives with the start.
 *
 * `only`: the files, by their path from the root, that nobody may have to wait for, and the part that wants them. A new
 * one in those folders needs no other line: whoever makes it arrive with the start or with `play` is told.
 */
export function codeParts(only: Readonly<Record<string, RegExp>> = {}): Plugin {
  let folder = '',
    root = '';
  return {
    name: 'code-parts',
    apply: 'build',
    // Or Vite would give its own.
    enforce: 'pre',
    configResolved(config) {
      root = resolve(config.root);
      folder = join(root, 'src/parts') + sep;
    },
    load: (id) => (id === LOADER ? ONLY_LOADS : null),
    generateBundle(_options, bundle) {
      const all = chunksOf(bundle),
        start = closure(
          [...all.values()].filter(({ isEntry }) => isEntry).map(({ fileName }) => fileName),
          all,
        );
      for (const chunk of all.values()) {
        if (chunk.code.includes(OF_THE_LOADER))
          this.error(
            `Vite has changed its loader, which is back in ${chunk.fileName}: see LOADER in scripts/build/parts.ts.`,
          );
        const styles = [...(chunk.viteMetadata?.importedCss ?? [])];
        if (styles.length > 0 && !start.has(chunk.fileName))
          this.error(
            `Nobody would bring ${styles.join(', ')}, which a part needs: import it with ?inline, as parts/cards.ts.`,
          );
      }
      const home = new Map(
        Object.values(bundle)
          .filter(isChunk)
          .flatMap((chunk) => chunk.moduleIds.map((id) => [id, chunk] as const)),
      );
      const show = (path: string): string => relative(root, path);
      const partOf = ({ facadeModuleId }: Rolldown.OutputChunk): string | null =>
        facadeModuleId?.startsWith(folder) ? basename(facadeModuleId, '.ts') : null;
      const waited = closure(
        [...all.values()].filter((chunk) => chunk.isEntry || partOf(chunk) === 'play').map((chunk) => chunk.fileName),
        all,
      );
      for (const [id, { fileName }] of home) {
        const part = Object.keys(only).find((name) => only[name].test(show(id)));
        if (part === undefined || !waited.has(fileName)) continue;
        const users = (this.getModuleInfo(id)?.importers ?? []).filter((user) => {
          const at = home.get(user);
          return at !== undefined && waited.has(at.fileName);
        });
        this.error(
          `${show(id)} is only for the part "${part}", and nobody may have to wait for it to play. It is used by ` +
            `${users.map(show).join(', ') || 'another part'}: import only its types there, or move what both need out of it.`,
        );
      }
      for (const id of this.getModuleIds()) {
        if (!id.startsWith(folder)) continue;
        const part = basename(id, '.ts');
        const chunk = Object.values(bundle).find((one) => isChunk(one) && one.facadeModuleId === id);
        for (const named of this.getModuleInfo(id)?.importedIds ?? []) {
          const where = home.get(named);
          // In a file of its own, or in the group of vite.config.ts with its name.
          if (!where || where === chunk || where.name === part) continue;
          const users = (this.getModuleInfo(named)?.importers ?? []).filter((user) => home.get(user) === where);
          this.error(
            `${show(named)} belongs to the part "${part}", but it arrives with "${where.name}" because of ` +
              `${users.map(show).join(', ') || 'another part'}. Import only its types there, or take it out of ${show(id)}.`,
          );
        }
      }
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle, chunk: entry }) {
        if (!bundle || !entry) return [];
        const chunks = chunksOf(bundle);
        const parts = [...chunks.values()].filter(({ facadeModuleId }) => facadeModuleId?.startsWith(folder));
        const names = new Set(parts.map(({ fileName }) => fileName));
        const start = closure([entry.fileName, ...entry.dynamicImports.filter((name) => !names.has(name))], chunks);
        return parts.map(({ fileName, name }) => ({
          tag: 'meta',
          attrs: {
            name: `part:${name}`,
            // Its own, and what it shares with another part, which whoever arrives first brings.
            content: [...closure([fileName], chunks)]
              .filter((one) => !start.has(one))
              .map((one) => `./${one}`)
              .join(' '),
          },
          injectTo: 'head' as const,
        }));
      },
    },
  };
}
