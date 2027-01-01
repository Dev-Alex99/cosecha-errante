import style from '../epilogue/stage.css?inline';

export { made, tellLast } from '../epilogue/stage.ts';

// The same as in map.ts: nobody sees any of it before this arrives.
const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
