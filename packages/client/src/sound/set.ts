import type { RecordedSet } from './library.ts';
import type { Manifest } from './sounds.ts';

// The recorded sounds are whatever there is in set/. Without that folder, the game makes its own. Only Vite understands
// this file, so nothing the tests load can import it.

const [manifest] = Object.values(import.meta.glob<Manifest>('./set/manifest.json', { eager: true, import: 'default' }));
const files = import.meta.glob<string>('./set/*.{webm,m4a}', { eager: true, query: '?url', import: 'default' });

export const recorded: RecordedSet | null = manifest
  ? { manifest, urls: Object.fromEntries(Object.entries(files).map(([path, url]) => [path.replace(/.*\//, ''), url])) }
  : null;
