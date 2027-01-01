import { ofTab } from './storage.ts';

/** What was asked for in the menu, for the next page to go on with it: a game alone, a room of one's own, or that room or village. */
export type Wish = 'solo' | 'create' | { room: string };

/** Of this tab only, and only for the page that comes right after. */
const WISH_KEY = 'ce:wish';

/** What the page before this one, of an older version, was asked for. It is given once. */
export function takeWish(): Wish | null {
  const wish = ofTab.read(WISH_KEY);
  ofTab.erase(WISH_KEY);
  return wish === null || wish === 'solo' || wish === 'create' ? wish : { room: wish };
}
export function leaveWish(wish: Wish): void {
  ofTab.write(WISH_KEY, typeof wish === 'string' ? wish : wish.room);
}

/** What the answer may take, in ms. After it, the game starts with what there is. */
const PATIENCE = 1500;

/**
 * Whether the server no longer has `file`, whose name changes with anything of the version. Without an answer there is
 * no newer version to go to.
 */
export async function isGone(file: string): Promise<boolean> {
  try {
    const { status } = await fetch(file, {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(PATIENCE),
    });
    return status === 404;
  } catch {
    return false;
  }
}
