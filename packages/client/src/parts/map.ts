import style from '../growth/map.css?inline';

export { JourneyMap } from '../growth/map.ts';

// Nothing of the map is seen before this arrives, so its styles do not make the menu wait.
const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
