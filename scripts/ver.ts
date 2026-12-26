// `pnpm ver <escenario>`: plays a scenario in a real browser, without waiting for real time, and leaves pictures,
// state and logs in .verify/ver/<escenario>/. Without arguments it explains itself.
import { build, draw, save } from './arte/pack.ts';
import { messageOf } from './arte/pictures.ts';
import { USAGE, parseOptions, type Options } from './ver/options.ts';
import { SOFTWARE_GPU } from './ver/browser.ts';
import { ver } from './ver/run.ts';

// The pictures always show the drawings as they are now, even if nobody packed them.
try {
  const { clips } = await draw();
  const { atlas, files } = await build(clips);
  const changed = save(files);
  if (changed.length > 0) console.log(`atlas empaquetado: cambia ${changed.join(', ')}`);
  if (process.argv[2] === 'clip') {
    const { showClip } = await import('./ver/clip.ts');
    console.log(showClip(process.argv.slice(3), atlas));
    process.exit(0);
  }
} catch (error) {
  console.error(`error: ${messageOf(error)}`);
  process.exit(1);
}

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
