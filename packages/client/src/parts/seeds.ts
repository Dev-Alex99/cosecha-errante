import type { Seeds } from '@ce/shared';
import type { Shows } from '../difficulty.ts';
import style from '../growth/seeds.css?inline';
import type { Icons } from '../icons.ts';
import type { View } from '../render/view.ts';
import { SeedChoice, Sown } from '../seed-choice.ts';

/** Only for whoever has a crop to choose. `choose`: those that this player asks for. */
export function openSeeds(view: View, icons: Icons, choose: (seeds: Seeds) => void): Shows {
  const sown = new Sown();
  if (view.cast) view.cast.sown = sown;
  const choice = new SeedChoice(icons, sown, choose);
  return (run, me, roster) => choice.show(run, me, roster);
}

const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
