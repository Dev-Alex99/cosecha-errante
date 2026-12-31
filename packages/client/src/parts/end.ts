import style from '../growth/end.css?inline';
import { OF_THE_TREE } from '../sound/tree.ts';

export { Ending } from '../growth/end.ts';
export const made = OF_THE_TREE;

// As in map.ts.
const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
