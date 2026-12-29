/** What to wait before asking again for what did not arrive, in ms. After the last one it is given up. */
export const RETRIES = [2000, 8000] as const;
/** What a file may take, in ms: over a slow network, much less than this. After it, it counts as one that failed. */
const PATIENCE = 20_000;

export async function download(url: string, signal?: AbortSignal): Promise<Response> {
  const answer = await fetch(url, { signal });
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  return answer;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Brings things one after another, in the order in which they will be needed. One that fails, or that never ends, does not
 * hold the rest for long: it is asked for again once they have had their turn. Returns those that were given up.
 */
export async function bringInOrder<T extends string>(
  names: readonly T[],
  bring: (name: T, signal: AbortSignal) => Promise<void>,
): Promise<T[]> {
  const round = async (wanted: readonly T[]): Promise<T[]> => {
    const failed: T[] = [];
    for (const name of wanted) {
      try {
        await bring(name, AbortSignal.timeout(PATIENCE));
      } catch (cause) {
        console.warn(`No se pudo descargar ${name}`, cause);
        failed.push(name);
      }
    }
    return failed;
  };
  let left = await round(names);
  for (const wait of RETRIES) {
    if (left.length === 0) break;
    await sleep(wait);
    left = await round(left);
  }
  return left;
}
