// `pnpm ver <escenario>`: plays a scenario in a real browser, without waiting for real time, and leaves pictures,
// state and logs in .verify/ver/<escenario>/. Without arguments it explains itself.
import { USAGE, parseOptions, type Options } from './ver/options.ts';
import { SOFTWARE_GPU } from './ver/browser.ts';
import { ver } from './ver/run.ts';

let options: Options;
try {
  options = parseOptions(process.argv.slice(2));
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exit(1);
}

// CI has no graphics card. Everywhere else, and in every other scenario, software drawing is a failure.
const software = Boolean(process.env.CI) && options.scenario === 'humo';
const { ok, text } = await ver(options, software ? { gpu: SOFTWARE_GPU, acceptSoftware: true } : {});
console.log(text);
process.exit(ok ? 0 : 1);
