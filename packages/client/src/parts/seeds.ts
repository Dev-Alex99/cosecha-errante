import type { Seeds } from '@ce/shared';
import style from '../growth/seeds.css?inline';
import type { Icons } from '../icons.ts';
import type { View } from '../render/view.ts';
import { SeedChoice, Sown } from '../seed-choice.ts';

/** Only for whoever has a crop to choose. `choose`: those that this player asks for. */
export function openSeeds(view: View, icons: Icons, choose: (seeds: Seeds) => void): SeedChoice {
  const sown = new Sown();
  if (view.cast) view.cast.sown = sown;
  return new SeedChoice(icons, sown, choose);
}

const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
