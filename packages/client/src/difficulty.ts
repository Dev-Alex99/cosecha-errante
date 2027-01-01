import { Difficulty } from '@ce/shared';
import type { Link } from './net.ts';
import { $ } from './page.ts';

/** What the player reads of each one. */
export const DIFFICULTIES: Readonly<Record<Difficulty, { name: string; text: string }>> = {
  [Difficulty.Normal]: { name: 'Normal', text: 'Para empezar: perdona algún descuido.' },
  [Difficulty.Hard]: { name: 'Alta', text: 'Muchos más parásitos cada noche.' },
};

/** With `?dificultad=alta`: whoever makes a room, or plays alone, finds it already chosen. */
export function askDifficulty(link: Link): void {
  if (new URLSearchParams(location.search).get('dificultad') === 'alta')
    link.send({ t: 'difficulty', difficulty: Difficulty.Hard });
}

/** The difficulties in the window of the room, for whoever can change it and for whoever can only look. */
export class DifficultyChoice {
  private readonly radios: HTMLInputElement[] = [];
  private chosen: Difficulty | null = null;

  constructor(choose: (difficulty: Difficulty) => void) {
    for (const difficulty of Object.values(Difficulty)) {
      const { name, text } = DIFFICULTIES[difficulty];
      const label = document.createElement('label'),
        radio = document.createElement('input'),
        title = document.createElement('b'),
        line = document.createElement('small');
      Object.assign(radio, { type: 'radio', name: 'difficulty', value: String(difficulty) });
      radio.addEventListener('change', () => {
        // The browser has marked it, but only the server knows whether it still could be changed.
        this.mark();
        choose(difficulty);
      });
      title.textContent = name;
      line.textContent = text;
      label.append(radio, title, line);
      $('#difficulty').append(label);
      this.radios.push(radio);
    }
  }

  /** `who` is the one that chooses, or empty if there is nobody else to tell apart. */
  show(chosen: Difficulty, mine: boolean, who: string): void {
    this.chosen = chosen;
    this.mark();
    $<HTMLFieldSetElement>('#difficulty').disabled = !mine;
    $('#difficulty legend').textContent = who ? `Dificultad · ${who}` : 'Dificultad';
  }

  private mark(): void {
    for (const radio of this.radios) radio.checked = radio.value === String(this.chosen);
  }
}
