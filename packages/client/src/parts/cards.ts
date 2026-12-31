import style from '../cards.css?inline';

export { Cards } from '../cards.ts';

// The same as in map.ts: the menu waited for them, and nobody chooses anything there.
const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
