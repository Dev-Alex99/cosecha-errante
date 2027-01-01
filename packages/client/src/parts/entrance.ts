import style from '../entrance/stage.css?inline';

export { openScene } from '../entrance/stage.ts';
export { OF_THE_ENTRANCE as made } from '../sound/entrance.ts';

// The same as in map.ts: nobody sees any of it before this arrives.
const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
