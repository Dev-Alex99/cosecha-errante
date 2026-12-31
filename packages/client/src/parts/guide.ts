import style from '../guide/guide.css?inline';

export { startGuide } from '../guide/guide.ts';

const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
