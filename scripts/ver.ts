// `pnpm ver <escenario>`: plays a scenario in a real browser, without waiting for real time, and leaves pictures,
// state and logs in .verify/ver/<escenario>/. Without arguments it explains itself.
import { build, draw, save } from './arte/pack.ts';
import { messageOf } from './arte/pictures.ts';
import { USAGE, parseContest, parseOptions, type Contest, type Options } from './ver/options.ts';
import { contra } from './ver/contra.ts';
import { SOFTWARE_GPU } from './ver/browser.ts';
import { ver } from './ver/run.ts';

const clip = process.argv[2] === 'clip';
// The pictures always show the drawings as they are now, even if nobody packed them. `verify` has just checked that they
// are, which takes as long as packing them.
try {
  if (clip || !process.env.ARTE_CHECKED) {
    const { clips } = await draw();
    const { atlases, files } = await build(clips);
    const changed = save(files);
    if (changed.length > 0) console.log(`dibujos empaquetados: cambia ${changed.join(', ')}`);
    if (clip) {
      const { showClip } = await import('./ver/clip.ts');
      console.log(showClip(process.argv.slice(3), [...atlases.values()]));
      process.exit(0);
    }
  }
} catch (error) {
  console.error(`error: ${messageOf(error)}`);
  process.exit(1);
}

let options: Options | Contest;
try {
  const argv = process.argv.slice(2);
  options = parseContest(argv) ?? parseOptions(argv);
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exit(1);
}

if ('against' in options) {
  const { ok, text } = await contra(options);
  console.log(text);
  process.exit(ok ? 0 : 1);
}

// CI has no graphics card. Everywhere else, and in every other scenario, software drawing is a failure.
const software = Boolean(process.env.CI) && options.scenario === 'humo';
const { ok, text } = await ver(options, software ? { gpu: SOFTWARE_GPU, acceptSoftware: true } : {});
console.log(text);
process.exit(ok ? 0 : 1);
