/** What is written in each field, one letter after another. A village has eight in its code, and a room, four. */
const FIELDS: Readonly<Record<string, { letters: string; most: number }>> = {
  // No code has 0, 1, O or I.
  code: { letters: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', most: 8 },
  name: { letters: 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ ÁÉÍÓÚ', most: 14 },
};
export const isWritten = (el: Element | null): el is HTMLInputElement => el !== null && el.id in FIELDS;

/** Writes in a field without a keyboard: a wheel of letters in each place, which goes up and down. */
export class Wheel {
  private field: HTMLInputElement | null = null;
  private letters = '';
  private most = 0;
  private word: string[] = [];
  private at = 0;
  private readonly el = document.createElement('div');

  constructor() {
    this.el.className = 'wheel';
    this.el.ariaHidden = 'true';
  }

  get isOpen(): boolean {
    return this.field !== null;
  }

  open(field: HTMLInputElement): void {
    ({ letters: this.letters, most: this.most } = FIELDS[field.id]);
    this.field = field;
    this.word = Array.from(field.value.toUpperCase())
      .filter((one) => this.letters.includes(one))
      .slice(0, this.most);
    this.at = Math.min(this.word.length, this.most - 1);
    // Where it is measured from, and with its letters.
    field.after(this.el);
    this.el.style.left = `${field.offsetLeft}px`;
    field.classList.add('turned');
    this.show();
  }
  close(): void {
    this.field?.classList.remove('turned');
    this.field = null;
    this.el.remove();
  }

  /** 1, the next letter; -1, the one before. In an empty place, the first and the last. */
  turn(way: 1 | -1): void {
    const { letters, word, at } = this;
    const now = at < word.length ? letters.indexOf(word[at]) : way > 0 ? -1 : 0;
    word[at] = letters[(now + way + letters.length) % letters.length];
    this.write();
  }
  /** To the next place, if there is something in this one, or to the one before. */
  go(way: 1 | -1): void {
    this.at = Math.max(0, Math.min(this.at + way, this.word.length, this.most - 1));
    this.show();
  }
  /** Takes away this letter, or the one before. False if there was none. */
  erase(): boolean {
    if (this.word.length === 0) return false;
    if (this.at === this.word.length) this.at--;
    this.word.splice(this.at, 1);
    this.write();
    return true;
  }

  /** As if somebody had written it: a code is kept for when the page is loaded again. */
  private write(): void {
    const field = this.field!,
      text = this.word.join('');
    field.value = field.id === 'name' ? text.charAt(0) + text.slice(1).toLowerCase() : text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    this.show();
  }
  private show(): void {
    const { word, at, letters } = this;
    const beside = (way: number): string => {
      const now = letters.indexOf(word[at] ?? '');
      return now < 0 ? letters.at(way > 0 ? 0 : -1)! : letters[(now + way + letters.length) % letters.length];
    };
    const places = Array.from({ length: Math.min(this.most, Math.max(word.length, at) + 1) }, (_, i) => {
      const place = document.createElement('span');
      place.textContent = word[i] === undefined ? '·' : word[i] === ' ' ? '_' : word[i];
      if (i === at) {
        place.className = 'now';
        place.dataset.before = beside(-1).replace(' ', '_');
        place.dataset.after = beside(1).replace(' ', '_');
      }
      return place;
    });
    this.el.replaceChildren(...places);
  }
}
