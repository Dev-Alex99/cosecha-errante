import style from '../touch/touch.css?inline';

export { startTouch } from '../touch/start.ts';

const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
