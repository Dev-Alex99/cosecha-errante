/** What to wait before asking again for what did not arrive, in ms. After the last one it is given up. */
export const RETRIES = [2000, 8000] as const;
/** What a file may take, in ms: over a slow network, much less than this. After it, it counts as one that failed. */
const PATIENCE = 20_000;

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

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * What a game can start without. It is brought one after another, in the order in which it will be needed. What fails, or
 * never ends, does not hold the rest for long: it is asked for again once they have had their turn.
 */
export class Later<T extends string> {
  /** Something was given up because it is not there any more. It is said only once. */
  onGone: () => void = () => {};
  private left: readonly T[];
  private again = false;
  private told = false;
  private running: Promise<void> | null = null;
  private readonly bring: (name: T, how: Asking) => Promise<void>;

  constructor(names: readonly T[], bring: (name: T, how: Asking) => Promise<void>) {
    this.left = names;
    this.bring = bring;
  }

  /** Asks for whatever is missing, a limited number of times. Whoever calls while it does so waits for the same. */
  load(): Promise<void> {
    return (this.running ??= this.insist().finally(() => (this.running = null)));
  }

  private async insist(): Promise<void> {
    let gone = await this.round();
    for (const wait of RETRIES) {
      if (this.left.length === 0) return;
      await sleep(wait);
      gone = await this.round();
    }
    if (!gone || this.told) return;
    this.told = true;
    this.onGone();
  }

  /** Once for each. Returns whether any of them is gone. */
  private async round(): Promise<boolean> {
    const failed: T[] = [];
    let gone = false;
    for (const name of this.left) {
      try {
        await this.bring(name, { signal: AbortSignal.timeout(PATIENCE), again: this.again });
      } catch (cause) {
        console.warn(`No se pudo descargar ${name}`, cause);
        failed.push(name);
        gone ||= cause instanceof Gone;
      }
    }
    this.left = failed;
    this.again = true;
    return gone;
  }
}
