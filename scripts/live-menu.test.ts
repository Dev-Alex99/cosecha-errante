import { LIVE_PARTS } from './files.mjs';

/** As live.test.ts, with what happens until a game starts. Apart, so that in CI another machine runs it. */
for (const name of LIVE_PARTS['live-menu']) await import(`./live/${name}.ts`);
