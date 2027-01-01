/** What to wait before asking again for what did not arrive, in ms. After the last one it is given up. */
export const RETRIES = [2000, 8000] as const;
/** What a file may take, in ms: over a slow network, much less than this. After it, it counts as one that failed. */
export const PATIENCE = 20_000;

/** The same two when somebody waits for it, in ms: before half a minute they know whether it is going to come. */
export const HURRY = { rest: 500, patience: 8000 } as const;

export interface Asking {
  signal?: AbortSignal;
  /** It came wrong before. The browser may have kept it as it came, and would give the same one for ever. */
  again?: boolean;
}

/** The server no longer has it: most likely, there is a newer version of the game. */
export class Gone extends Error {}

export async function download(url: string, { signal, again = false }: Asking = {}): Promise<Response> {
  const answer = await fetch(url, { signal, cache: again ? 'reload' : 'default' });
  if (answer.ok) return answer;
  throw new (answer.status === 404 ? Gone : Error)(`${url}: ${answer.status}`);
}

/** One that has not arrived. */
interface Missing {
  /** In a row, since it was last asked for from the beginning. */
  failures: number;
  /** It came wrong some time. */
  again: boolean;
  /** What ends its wait, while it is not over. */
  rest: ReturnType<typeof setTimeout> | null;
}

/**
 * What a game can start without. It is brought one after another, in the order in which it is needed. What fails, or
 * never ends, does not hold the rest for long: it is asked for again once they have had their turn.
 */
export class Later<T extends string> {
  /** Something was given up because it is not there any more. It is said only once. */
  onGone: () => void = () => {};
  private readonly missing: Map<T, Missing>;
  private wanted: readonly T[];
  private told = false;
  private running: Promise<void> | null = null;
  /** Those of `RETRIES`. The tests that wait for the real clock make them shorter. */
  private rests: readonly number[] = RETRIES;
  /** Somebody cannot go on without it. */
  private isHurried = false;
  /** What gives up the one that is on its way. */
  private asking: AbortController | null = null;
  /** Ends with that one, whichever way it ends. */
  private over = new AbortController();
  /** There may be something to ask for before the wait is over. */
  private wake = (): void => {};
  private readonly bring: (name: T, how: Asking) => Promise<void>;
  private readonly patience: number;

  /** `patience`: what one may take, in ms. After it, it counts as one that failed. */
  constructor(names: readonly T[], bring: (name: T, how: Asking) => Promise<void>, patience = PATIENCE) {
    this.missing = new Map(names.map((name) => [name, { failures: 0, again: false, rest: null }]));
    this.wanted = names;
    this.bring = bring;
    this.patience = patience;
  }

  /**
   * Those that are needed now, the first one first. What is on its way goes on, and the rest waits for its moment. It can
   * be said as often as wanted: nothing that has arrived or was given up is asked for again. For that one, see `load`.
   */
  want(names: readonly T[]): Promise<void> {
    this.wanted = names;
    this.wake();
    if (!this.running && this.left().length > 0) this.running = this.run();
    return this.running ?? Promise.resolve();
  }

  /** Nobody needs those any more, whatever else is wanted, which goes on. By the end, none of them is on its way. */
  drop(names: readonly T[]): Promise<void> {
    return this.want(this.wanted.filter((name) => !names.includes(name)));
  }
  isWanted(name: T): boolean {
    return this.wanted.includes(name);
  }

  /** Those, or what was already wanted, a limited number of times more for what was given up. */
  load(names: readonly T[] = this.wanted): Promise<void> {
    for (const one of this.missing.values()) if (one.failures > RETRIES.length) one.failures = 0;
    return this.want(names);
  }

  /** All that has not arrived, whether it is needed or not. For the tools. */
  everything(): Promise<void> {
    return this.load([...this.missing.keys()]);
  }

  /** Whether there is nothing left to bring. */
  get isDone(): boolean {
    return this.missing.size === 0;
  }

  /** As `load`, for somebody who cannot go on without it: see `HURRY`. */
  async hurry(): Promise<void> {
    this.isHurried = true;
    this.limit(HURRY.patience);
    for (const one of this.missing.values()) {
      if (one.rest !== null) clearTimeout(one.rest);
      one.rest = null;
    }
    await this.load();
    this.isHurried = false;
  }

  /** What is on its way is given up after that long. Once it is over, nothing is left waiting for that moment. */
  private limit(ms: number): void {
    const { asking } = this;
    if (asking) AbortSignal.timeout(ms).addEventListener('abort', () => asking.abort(), { signal: this.over.signal });
  }

  /** It is no longer here: the next time that it is wanted, it is brought as the first one. */
  forget(name: T): void {
    this.missing.set(name, { failures: 0, again: false, rest: null });
  }

  /** What is wanted, has not arrived and has not been given up. First, what has failed the least. */
  private left(): [T, Missing][] {
    return this.wanted
      .flatMap((name): [T, Missing][] => {
        const one = this.missing.get(name);
        return one && one.failures <= RETRIES.length ? [[name, one]] : [];
      })
      .toSorted(([, a], [, b]) => a.failures - b.failures);
  }

  private async run(): Promise<void> {
    for (let left = this.left(); left.length > 0; left = this.left()) {
      const next = left.find(([, { rest }]) => rest === null);
      if (next) await this.attempt(...next);
      else await new Promise<void>((resolve) => (this.wake = resolve));
    }
    this.running = null;
  }

  private async attempt(name: T, one: Missing): Promise<void> {
    this.asking = new AbortController();
    this.over = new AbortController();
    this.limit(this.isHurried ? Math.min(HURRY.patience, this.patience) : this.patience);
    try {
      await this.bring(name, { signal: this.asking.signal, again: one.again });
      this.missing.delete(name);
    } catch (cause) {
      console.warn(`No se pudo descargar ${name}`, cause);
      one.again = true;
      const wait = this.rests[one.failures++];
      if (wait !== undefined) {
        one.rest = setTimeout(
          () => {
            one.rest = null;
            this.wake();
          },
          this.isHurried ? Math.min(HURRY.rest, wait) : wait,
        );
      } else if (cause instanceof Gone && !this.told) {
        this.told = true;
        this.onGone();
      }
    } finally {
      this.asking = null;
      this.over.abort();
    }
  }
}
