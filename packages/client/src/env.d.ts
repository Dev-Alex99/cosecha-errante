/** What the build can fix. See vite.config.ts. */
interface ImportMetaEnv {
  /** Address of the game server, if it is not the one that gives the page. */
  readonly VITE_SERVIDOR?: string;
}
