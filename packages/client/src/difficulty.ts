import { Difficulty, type RosterEntry, type RunState } from '@ce/shared';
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

/** Who chooses comes with the run, and their name, with the list of players. */
export type Shows = (run: RunState, me: number, roster: readonly RosterEntry[]) => void;

/** Whoever opened the room chooses for all, unless it is that of a journey under way. */
export const chooses = (
  { resumes, leader }: RunState,
  me: number,
  roster: readonly RosterEntry[],
): { mine: boolean; name: string } => ({
  mine: leader === me && !resumes,
  name: roster.find(({ id }) => id === leader)?.name ?? 'otro jugador',
});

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

  /** `alone`: there is nobody else to tell apart. */
  show(run: RunState, me: number, roster: readonly RosterEntry[], alone: boolean): void {
    const { difficulty, resumes } = run,
      { mine, name } = chooses(run, me, roster);
    const who = resumes ? 'la de este viaje' : alone ? '' : mine ? 'la eliges tú' : `la elige ${name}`;
    this.chosen = difficulty;
    this.mark();
    $<HTMLFieldSetElement>('#difficulty').disabled = !mine;
    $('#difficulty').classList.toggle('fixed', resumes);
    $('#difficulty legend').textContent = who ? `Dificultad · ${who}` : 'Dificultad';
  }

  private mark(): void {
    for (const radio of this.radios) radio.checked = radio.value === String(this.chosen);
  }
}
