import style from '../bane.css?inline';
import { Edges } from '../edges.ts';
import type { Hud } from '../hud.ts';
import { Reign } from '../reign.ts';
import { Headroom } from '../render/headroom.ts';
import type { View } from '../render/view.ts';

// The same as in map.ts: nothing of this is seen before there is a boss.
const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);

/** The life of whoever there is to bring down, in a game that already has everything else. */
export function startReign(hud: Hud, view: View): void {
  view.addBane(new Headroom(hud.addBane({ Reign, Edges })));
}
