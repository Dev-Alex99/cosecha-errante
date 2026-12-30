import { UPGRADE_CARDS } from '../entities/index.ts';
import type { View } from '../render/view.ts';
import { picture, type Skin } from './common.ts';

/** The style that the address asks for. Each one brings its own code only if it is worn. */
export async function dress(view: View): Promise<Skin | null> {
  const name = new URLSearchParams(location.search).get('estilo');
  if (name !== 'bordado' && name !== 'savia') return null;
  document.body.classList.add('dressed');
  await view.later.load();
  if (name === 'savia') return new (await import('./savia.ts')).Sapling(view);
  const skin = await (await import('./bordado.ts')).bordado(view);
  for (const [id, card] of Object.entries(UPGRADE_CARDS))
    (skin as unknown as { icons: Map<number, unknown> }).icons.set(Number(id), picture(view.assets, card.icon));
  return skin;
}
