/** What a browser keeps for the page, as it was the last time. */
export interface Shelf {
  /** Null if there is nothing, or if the browser lets nobody look. */
  read: (key: string) => string | null;
  /** Whether it could: it may keep nothing, or have no room left. */
  write: (key: string, text: string) => boolean;
  erase: (key: string) => void;
}

/** With its storage blocked, a browser throws just for naming it. The game is played all the same, without remembering. */
function shelf(open: () => Storage): Shelf {
  return {
    read(key) {
      try {
        return open().getItem(key);
      } catch {
        return null;
      }
    },
    write(key, text) {
      try {
        open().setItem(key, text);
        return true;
      } catch {
        return false;
      }
    },
    erase(key) {
      try {
        open().removeItem(key);
      } catch {
        // There is nothing to take away.
      }
    },
  };
}

/** For another day, and for all its tabs. */
export const ofBrowser = shelf(() => localStorage);
/** Of this tab only, also after a reload. */
export const ofTab = shelf(() => sessionStorage);
