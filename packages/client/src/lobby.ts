import { MAX_PLAYERS, Phase, type RosterEntry, type RunState, type Snapshot } from '@ce/shared';
import { lostText } from './alerts.ts';

/** Their name, and what there is to know of them, on the list of players and in the room. */
export const calledIn = ({ id, name, online }: RosterEntry, me: number): string =>
  name + (id === me ? ' (tú)' : online ? '' : ' (reconectando)');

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

/** For whoever does not see the flowers: who has come in and who has gone, and nothing of those who were already there. */
export function newsOfRoom(before: readonly RosterEntry[], now: readonly RosterEntry[]): string {
  const without = (all: readonly RosterEntry[], some: readonly RosterEntry[]): string[] =>
    all.filter(({ id, name }) => !some.some((one) => one.id === id && one.name === name)).map((one) => one.name);
  return [
    ...without(before, now).map((name) => `Se ha ido ${name}.`),
    ...without(now, before).map((name) => `Ha entrado ${name}.`),
  ].join(' ');
}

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
