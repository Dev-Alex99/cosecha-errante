import { MAX_PLAYERS, Phase, type RosterEntry, type RunState, type Snapshot } from '@ce/shared';
import { lostText } from './alerts.ts';
import { PLAYER_COLORS } from './art/drawings.ts';
import { $ } from './page.ts';

/** Their name, and what there is to know of them, on the list of players and in the room. */
const calledIn = ({ id, name, online }: RosterEntry, me: number): string =>
  name + (id === me ? ' (tú)' : online ? '' : ' (reconectando)');

/** Each player, in the corner of a game, with their colour and their shape. */
export function teamMate(one: RosterEntry, me: number): HTMLElement {
  const li = document.createElement('li');
  li.style.setProperty('--c', PLAYER_COLORS[one.id]);
  li.dataset.mark = String(one.id);
  li.classList.toggle('off', !one.online);
  li.textContent = calledIn(one, me);
  return li;
}

/** From then on there is a game, whatever is over it. */
export function leaveMenu(): void {
  $('#menu').hidden = true;
  $('#hud').hidden = false;
}

/** How long a room waits for what grows around it, in ms. */
export const ROOM_WAITS = 1000;
/**
 * How a room is seen, which is decided before it opens: what has been shown does not move under the mouse. If what grows
 * around it takes too long, it is a window, and so it stays until another one opens.
 */
export class Opening {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private isLate = false;
  private chosen: 'grown' | 'window' | null = null;

  /** Null if it cannot be seen yet: then `again` is called, unless it closes before. */
  look(hasCome: boolean, again: () => void): 'grown' | 'window' | null {
    if (this.chosen === null && !hasCome && !this.isLate) {
      this.timer ??= setTimeout(() => {
        this.isLate = true;
        again();
      }, ROOM_WAITS);
      return null;
    }
    clearTimeout(this.timer);
    return (this.chosen ??= hasCome ? 'grown' : 'window');
  }

  /** There is no room any more. */
  close(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.isLate = false;
    this.chosen = null;
  }
}

/** Each seat of a room, with whoever is in it. Always the same elements: they may be moving. None without `roster`. */
export function fillSeats(list: HTMLElement, roster: readonly RosterEntry[] | null, me: number): void {
  if (!roster) return list.replaceChildren();
  while (list.children.length < MAX_PLAYERS) list.append(document.createElement('li'));
  [...list.children].forEach((li, i) => {
    const one = roster.at(i);
    li.textContent = one ? calledIn(one, me) : 'libre';
    li.classList.toggle('off', !one?.online);
  });
}

/** What brings somebody else to that room. */
export const linkTo = (code: string): string => new URL(`?sala=${code}`, location.href).href;

export interface Told {
  phase: number;
  /** Empty for whoever plays alone. */
  code: string;
  run: RunState | null;
  roster: readonly RosterEntry[];
  /** What there is of another day. */
  leftBefore: string;
  latest: Snapshot | null;
  stretch: number | undefined;
}

/** Before a game and after it: the title, what is said under it, and what its button does. */
export function tellRoom({ phase, code, run, roster, leftBefore, latest, stretch }: Told): [string, string, string] {
  const solo = code === '';
  if (phase === Phase.Lobby) {
    const go = run?.resumes ? 'Seguir el viaje' : 'Zarpar';
    return solo
      ? [
          run?.resumes ? 'Tu viaje te espera' : 'Jugar solo',
          `${leftBefore}${run?.resumes ? '' : 'Elige cómo quieres la travesía.'}`,
          go,
        ]
      : [`Sala ${code}`, `${leftBefore}Comparte el código o este enlace:`, go];
  }
  const nameOf = (id: number): string => roster.find((one) => one.id === id)?.name ?? '?';
  const kills = (run?.players ?? [])
    .map(({ id, kills: n }) => `${nameOf(id)}: ${n ?? 0} ${n === 1 ? 'baja' : 'bajas'}`)
    .join('\n');
  return phase === Phase.Won
    ? [
        solo ? '¡Llegaste!' : '¡Llegaron!',
        `${solo ? 'Superaste' : 'Superaron'} las tres etapas, y la bestia cruza el último paso.\n${kills}`,
        'Otra travesía',
      ]
    : ['La bestia cayó', `${lostText(latest, solo, stretch)}\n${kills}`, 'Intentar de nuevo'];
}
