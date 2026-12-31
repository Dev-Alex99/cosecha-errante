import style from '../growth/pages.css?inline';

export { growPages } from '../pages.ts';

// Until this and the room arrive, each one is a window.
const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
