import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { TICK_RATE } from '../../packages/shared/src/index.ts';
import type { Atlas } from '../arte/pack.ts';
import { stripOf } from '../arte/strip.ts';

const ROOT = resolve(import.meta.dirname, '../..');

/** `pnpm ver clip <name>`: leaves the strip of a clip in .verify/ver/clip/ and says what is in it. No browser needed. */
export function showClip(args: string[], atlases: readonly Atlas[], folder = join(ROOT, '.verify/ver/clip')): string {
  const names = atlases.flatMap(({ clips }) => Object.keys(clips));
  const [name] = args;
  const atlas = atlases.find(({ clips }) => Object.hasOwn(clips, name));
  if (args.length !== 1 || !atlas) throw new Error(`uso: pnpm ver clip <nombre>\nclips: ${names.join(', ')}`);
  const { ticks, loop, impact } = atlas.clips[name];
  const { png, rows } = stripOf(name, atlas);
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${name}.png`);
  writeFileSync(file, png);
  const ms = (from: number, to: number): string =>
    `${Math.round((ticks.slice(from, to).reduce((sum, n) => sum + n, 0) * 1000) / TICK_RATE)} ms`;
  const blow =
    impact === null
      ? ''
      : ` · golpe en el fotograma ${impact}: ${ms(0, impact)} antes y ${ms(impact, ticks.length)} después`;
  return `${name} · ${ticks.length} fotogramas · ${ms(0, ticks.length)}${loop ? ', en bucle' : ''}${blow}\n${relative(ROOT, file)} · filas: ${rows.join('; ')}`;
}
