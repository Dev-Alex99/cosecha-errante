import { Phase, STRETCHES, isStop, type RunState, type Snapshot } from '@ce/shared';
import { rememberVillage, spelled } from './villages.ts';

/** What this player knows of the game now. */
export interface Knows {
  run: RunState | null;
  me: number;
  /** The key of their seat. */
  token: string;
  /** Without a server. */
  alone: boolean;
  latest: Snapshot | null | undefined;
  playing: boolean;
}

/** On one line: a browser would break it at the dash. */
const whole = (code: string): string => code.replace('-', '\u2060-\u2060');
/** The news of the village itself come a second after it is kept, and would take the place of anything said before. */
export const SAY_AFTER_MS = 2500;
/** Until what was going to be said is tried again. */
const SAY_AGAIN_MS = 1000;

/** Where the village of those who play now is kept, and what is said of it. Alone it has no code. */
export class OurVillage {
  private code = '';
  /** Whether the last thing that had to be kept is. Null if there has been nothing. */
  private kept: boolean | null = null;
  private isTold = false;
  private toSay: ReturnType<typeof setTimeout> | undefined;
  private readonly knows: () => Knows;
  private readonly advise: (text: string, seconds: number) => boolean;

  /** `advise`: false if there is something else to read. */
  constructor(knows: () => Knows, advise: OurVillage['advise']) {
    this.knows = knows;
    this.advise = advise;
  }

  /** In which part this journey would go on another day, from 1. Null if it would not. */
  private get next(): number | null {
    const { run, latest } = this.knows();
    if (!run || !latest || latest.phase === Phase.Won || latest.phase === Phase.Lost) return null;
    if (run.resumes || isStop(latest)) return run.stretch + 2;
    return run.stretch > 0 ? run.stretch + 1 : null;
  }

  /** So that this browser can go back to it. */
  note(): void {
    const { run, me, token } = this.knows(),
      { code } = this;
    if (!code || !run) return;
    const levels = Object.values(run.village.works).reduce((sum, { level }) => sum + level, 0);
    rememberVillage({ code, seat: me, token, at: Date.now(), levels, next: this.next });
  }

  hear({ code, kept }: { code: string; kept: boolean }): void {
    if (code === this.code && kept === this.kept) return;
    const { playing, alone } = this.knows();
    this.code = code;
    this.kept = kept;
    this.note();
    if (!kept)
      this.say(
        alone
          ? 'Tu pueblo no se ha podido guardar. ¿Juegas también en otra pestaña?'
          : 'El pueblo no se ha podido guardar. El juego lo sigue intentando.',
      );
    else if (!this.isTold) {
      this.isTold = true;
      if (!playing) return;
      this.say(
        code
          ? `Su pueblo se guarda: con el código ${whole(spelled(code))} siguen otro día. Está en la pausa.`
          : 'Tu pueblo se guarda en este navegador: puedes seguir otro día.',
      );
    }
  }
  /** As soon as nothing else is said. Only the last one waits. */
  private say(text: string, wait = SAY_AFTER_MS): void {
    clearTimeout(this.toSay);
    this.toSay = setTimeout(() => {
      if (this.knows().playing && !this.advise(text, 7)) this.say(text, SAY_AGAIN_MS);
    }, wait);
  }

  /** Before it starts: what there is of another day. */
  get leftBefore(): string {
    const { run } = this.knows();
    if (!run?.resumes) return this.kept ? 'El pueblo sigue como quedó.\n' : '';
    const left = STRETCHES - 1 - run.stretch;
    return `La bestia descansa en el pueblo. ${left === 1 ? 'Queda una etapa' : `Quedan ${left} etapas`}.\n`;
  }

  /** What whoever plays alone finds if they go now. */
  get ifYouGo(): string {
    if (this.kept === false) return 'No se ha podido guardar: si sales, puedes perderla.';
    return this.kept && this.next !== null
      ? 'Si sales, otro día sigues desde el último pueblo.'
      : 'Si sales, se pierde.';
  }

  /** How a group comes back another day. Empty if it cannot. */
  get wayBack(): string {
    const { code, kept } = this;
    if (!code) return kept === false && !this.knows().alone ? 'Todavía no se ha podido guardar su pueblo.' : '';
    // After the `#`, which browsers do not send: whoever keeps the addresses that are asked for does not get it.
    const href = new URL(`${location.pathname}#pueblo=${code}`, location.href).href;
    return `Pueblo ${spelled(code)}. Vuelvan a él otro día con ese código o este enlace:\n${href}${
      kept ? '' : '\nLo último todavía no se ha podido guardar.'
    }`;
  }

  /** What goes and what stays with another journey. */
  get otherJourney(): string {
    const stage = this.next;
    return `Se pierde el que espera en el pueblo: ${stage === null ? '' : `la etapa ${stage}, `}las mejoras de todos, el almacén y lo plantado. Las obras y las reliquias del pueblo se quedan.`;
  }
}
