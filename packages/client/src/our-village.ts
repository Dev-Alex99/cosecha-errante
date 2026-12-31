import { Phase, STRETCHES, isStop, type RunState, type Snapshot } from '@ce/shared';
import { rememberVillage, spelled } from './villages.ts';

/** What this player knows of the game now. */
export interface Knows {
  run: RunState | null;
  me: number;
  latest: Snapshot | null | undefined;
  playing: boolean;
}

/** On one line: a browser would break it at the dash. */
const whole = (code: string): string => code.replace('-', '\u2060-\u2060');
/** Until what was going to be said is tried again. */
const SAY_AGAIN_MS = 1000;

/** Where the village of those who play now is kept, and what is said of it. Alone it has no code. */
export class OurVillage {
  private code: string | null = null;
  private toSay = 0;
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
    const { run, me } = this.knows(),
      { code } = this;
    if (!code || !run) return;
    const levels = Object.values(run.village.works).reduce((sum, { level }) => sum + level, 0);
    rememberVillage({ code, seat: me, at: Date.now(), levels, next: this.next });
  }

  hear({ code, kept }: { code: string; kept: boolean }): void {
    const isNew = this.code === null;
    this.code = code;
    this.note();
    if (!kept) this.say('El pueblo no se ha podido guardar. El juego lo sigue intentando.');
    else if (isNew && this.knows().playing)
      this.say(
        code
          ? `Su pueblo se guarda: con el código ${whole(spelled(code))} siguen otro día. Está en la pausa.`
          : 'Tu pueblo se guarda en este navegador: puedes seguir otro día.',
      );
  }
  /** As soon as nothing else is said. Only the last one waits. */
  private say(text: string): void {
    clearTimeout(this.toSay);
    this.toSay = window.setTimeout(() => {
      if (this.knows().playing && !this.advise(text, 7)) this.say(text);
    }, SAY_AGAIN_MS);
  }

  /** Before it starts: what there is of another day. */
  get leftBefore(): string {
    const { run } = this.knows();
    if (!run?.resumes) return this.code === null ? '' : 'El pueblo sigue como quedó.\n';
    const left = STRETCHES - 1 - run.stretch;
    return `La bestia descansa en el pueblo. ${left === 1 ? 'Queda una etapa' : `Quedan ${left} etapas`}.\n`;
  }

  /** What whoever plays alone finds if they go now. */
  get ifYouGo(): string {
    return this.code !== null && this.next !== null
      ? 'Si sales, otro día sigues desde el último pueblo.'
      : 'Si sales, se pierde.';
  }

  /** How a group comes back another day. Empty if it cannot. */
  get wayBack(): string {
    const { code } = this;
    if (!code) return '';
    const { href } = new URL(`?pueblo=${code}`, location.href);
    return `Pueblo ${spelled(code)}. Vuelvan a él otro día con ese código o este enlace:\n${href}`;
  }
}
