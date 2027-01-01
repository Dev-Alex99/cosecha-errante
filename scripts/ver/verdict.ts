import { join, relative, resolve } from 'node:path';
import type { Difference } from '../repetir/compare.ts';
import type { Change } from './film.ts';

// What `pnpm ver … --contra` says of what it has seen.

const ROOT = resolve(import.meta.dirname, '../..');

export interface Report {
  ok: boolean;
  text: string;
}

export const seconds = (ms: number): string => (ms / 1000).toFixed(1);
export const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
const MORE = '          ';

function explain({ pixels, most, box: { left, top, right, bottom } }: Change): string {
  return `${plural(pixels, 'píxel').replace('píxels', 'píxeles')} entre ${left},${top} y ${right},${bottom}; el que más, ${most} de 255`;
}

/** Whether the drawing is all that changes, or the enemies, say, are already in another place. */
export function explainRules([first, ...rest]: Difference[]): string {
  if (!first) return 'la partida va igual: solo cambia el dibujo';
  const more = rest.length === 0 ? '' : ` y ${plural(rest.length, 'campo')} más`;
  return `la partida ya no es la misma: ${first.field}, ${first.base} en la base y ${first.here} aquí${more}`;
}

/** Which frames, and after which steps the interface, are not the same in both versions. By their number. */
export interface Changed {
  frames: Set<number>;
  screens: Set<number>;
}

interface First {
  frame: number;
  ms: number;
  change: Change;
  rules: Difference[];
}

export interface Seen {
  frames: number;
  changed: Changed;
  /** The first frame that changes. Only of those that were asked about. */
  first: First | null;
  /** The first change of the interface. */
  screen: Pick<First, 'ms' | 'change'> | null;
  /** What the picture does not tell. */
  notes: string[];
}

/** What came of a scenario, and how it is told. */
export interface Outcome {
  scenario: string;
  /** `new`: the base does not have it, and whatever came of it is no fault of this copy. */
  how: 'same' | 'other' | 'failed' | 'new';
  frames: number;
  lines: string[];
}

/** `dir`: where its pictures will be for whoever reads it. */
export function describe(name: string, dir: string, { frames, changed, first, screen, notes }: Seen): string[] {
  const file = (picture: string): string => relative(ROOT, join(dir, picture));
  const ORDER = 'arriba la base, en medio esta copia, abajo lo que cambia';
  const lines: string[] = [];
  if (first)
    lines.push(
      `DISTINTO  ${name} · desde el cuadro ${first.frame}, a los ${seconds(first.ms)} s · cambian ${changed.frames.size} de ${frames} cuadros`,
      `${MORE}${explain(first.change)}`,
      `${MORE}${explainRules(first.rules)}`,
      `${MORE}${file('distinto.png')}: ${ORDER}. Enteros: base.png y aqui.png`,
    );
  if (screen)
    lines.push(
      `DISTINTO  ${name} · la interfaz, a los ${seconds(screen.ms)} s`,
      `${MORE}${explain(screen.change)}`,
      `${MORE}${file('interfaz.png')}: ${ORDER}`,
    );
  if (lines.length === 0) lines.push(`igual     ${name} · ${plural(frames, 'cuadro')}`);
  return [...lines, ...notes.map((note) => `${MORE}AVISO: ${note}`)];
}

/**
 * The same of a scenario that the base does not have. It has played the one of this copy, and could do anything with it: that
 * it breaks or is seen in another way is told, but is not wrong. If this copy is the one that breaks, it is.
 */
export function asNew(outcome: Outcome, base: string): Outcome {
  const { scenario, how, lines } = outcome;
  const [first, ...rest] = lines;
  const reason = first.slice(first.indexOf(' · ') + 3);
  const broken = `${base}: `;
  if (how === 'failed' && !reason.startsWith(broken)) return outcome;
  const played = {
    same: 'se ve igual',
    other: `se ve distinto, ${reason}`,
    failed: `falla: ${reason.slice(broken.length)}`,
    new: reason,
  }[how];
  return {
    ...outcome,
    how: 'new',
    lines: [
      `NUEVO     ${scenario} · la base no lo tiene; si juega el de esta copia, ${played}`,
      ...rest.filter((l) => l.startsWith(MORE)),
    ],
  };
}

/** What is said at the end, of all of them. */
export interface Told {
  notes: string[];
  outcomes: Outcome[];
  seconds: number;
}

export function conclude({ notes, outcomes, seconds: time }: Told): Report {
  const count = (how: Outcome['how']): number => outcomes.filter((one) => one.how === how).length;
  const [failed, wrong, unknown] = [count('failed'), count('other'), count('new')];
  const lines = [...notes, ...outcomes.flatMap((one) => one.lines)];
  // With nothing else to compare there is no verdict, and it does not say that there is one.
  const compared = outcomes.filter(({ how }) => how !== 'new');
  const frames = compared.reduce((sum, one) => sum + one.frames, 0);
  const all = plural(compared.length, 'escenario'),
    played = `${all} · ${plural(frames, 'cuadro')} · ${time.toFixed(1)} s`;
  if (unknown > 0) lines.push(`sin contar ${plural(unknown, 'escenario')} que la base no tiene`);
  if (failed > 0) lines.push(`FALLO: sin comparar ${failed} de ${all}`);
  if (wrong > 0) lines.push(`DISTINTO en ${wrong} de ${played}`);
  const ok = wrong + failed === 0;
  if (ok && compared.length > 0) lines.push(`ok IGUAL en ${played}`);
  return { ok, text: lines.join('\n') };
}
