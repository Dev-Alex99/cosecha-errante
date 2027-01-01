import style from '../growth/room.css?inline';

export { flowerOf } from '../growth/seats.ts';
export { Grown } from '../grown.ts';
export { Newcomers } from '../render/newcomers.ts';
export { RoomPage } from '../room.ts';

// Until this arrives the room is a window, so its styles do not make the menu wait.
const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
