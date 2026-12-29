// `pnpm arte`: packs the drawings into the atlases that the game downloads. See packages/client/src/art/drawing.ts.
import { parseArgs } from 'node:util';
import { build, draw, outdated, save } from './arte/pack.ts';
import { messageOf } from './arte/pictures.ts';

const USAGE = `uso: pnpm arte           empaqueta los dibujos de packages/client/src/art/drawings/, cada parte en su atlas
     pnpm arte faltan    lista los estados y sucesos del juego, con su animación o sin ella
     pnpm arte --ci      falla si algún atlas no es el que sale de los dibujos; es lo que ejecuta verify
Para ver un clip entero: pnpm ver clip <nombre>.`;

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { ci: { type: 'boolean' } } });
  const [order, ...rest] = positionals;
  if (rest.length > 0 || (order !== undefined && (order !== 'faltan' || values.ci)))
    throw new Error(`argumentos que no valen\n\n${USAGE}`);
  const { clips, provisional } = await draw();
  if (order === 'faltan') {
    // Only here: it loads the cards, which need the atlas already packed.
    const { describeMissing } = await import('./arte/missing.ts');
    console.log(
      describeMissing(
        provisional,
        clips.map(({ name }) => name),
      ),
    );
  } else {
    const { atlases, files } = await build(clips);
    const stale = values.ci ? outdated(files) : save(files);
    if (values.ci && stale.length > 0)
      throw new Error(
        `packages/client/src/art/packed/ no es lo que sale de los dibujos (${stale.join(', ')}). Ejecuta pnpm arte y súbelo.`,
      );
    for (const [name, { clips: own, sizes, sheet }] of atlases) {
      const used = sizes.reduce((sum, { width, height }) => sum + width * height, 0);
      const kB = ['webp', 'json'].map(
        (type) => `${(files.get(`${name}.${type}`)!.length / 1000).toFixed(1)} kB ${type}`,
      );
      console.log(
        `${name.padEnd(9)} ${Object.keys(own).length} clips · ${sizes.length} dibujos distintos · ${sheet.width}x${sheet.height}, ` +
          `${Math.round((100 * used) / (sheet.width * sheet.height))}% ocupado · ${kB.join(' · ')}`,
      );
    }
    console.log(
      `ok  ${clips.length} clips en ${atlases.size} partes` +
        `${values.ci ? '' : stale.length > 0 ? ` · cambia ${stale.join(', ')}` : ' · sin cambios'}`,
    );
  }
} catch (error) {
  console.error(`error: ${messageOf(error)}`);
  process.exitCode = 1;
}
