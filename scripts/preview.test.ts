import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import { expect, it } from 'vitest';
import { withPreview } from '../packages/server/src/preview.ts';

const CLIENT = resolve(import.meta.dirname, '../packages/client');
const read = (file: string): PNG => PNG.sync.read(readFileSync(join(CLIENT, 'public', file)));

it('the server finds in the real page what a chat shows, and the picture is as it says', () => {
  const page = withPreview(readFileSync(join(CLIENT, 'index.html'), 'utf8'), 'https://game.example')!;
  const said = (name: string): string | undefined => new RegExp(`"${name}" content="([^"]+)"`).exec(page)?.[1];
  expect(said('og:title')).toBe('Cosecha Errante');
  // More than this is cut.
  expect(said('og:description')!.length).toBeLessThan(160);
  const file = said('og:image')!.replace('https://game.example/', ''),
    { width, height } = read(file);
  expect([width, height].map(String)).toEqual([said('og:image:width'), said('og:image:height')]);
  // Some chats leave out a heavier one.
  expect(statSync(join(CLIENT, 'public', file)).size).toBeLessThan(300_000);
});

it('the tab has an icon', () => {
  const [, file] = /<link rel="icon" type="image\/png" href="\.\/([^"]+)"/.exec(
    readFileSync(join(CLIENT, 'index.html'), 'utf8'),
  )!;
  expect(read(file)).toMatchObject({ width: 32, height: 32 });
});
