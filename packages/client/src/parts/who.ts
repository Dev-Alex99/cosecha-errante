import style from '../growth/who.css?inline';

export { Who } from '../who.ts';

const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
