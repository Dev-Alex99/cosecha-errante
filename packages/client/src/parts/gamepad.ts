import style from '../pad/pad.css?inline';

export { startPads } from '../pad/start.ts';

const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
