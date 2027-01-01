import style from '../growth/guests.css?inline';

export { INN } from '../entities/inn.ts';
export { GuestChoice } from '../guest-choice.ts';
export { Songs } from '../render/songs.ts';

const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);
