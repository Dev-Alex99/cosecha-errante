// `pnpm ver <escenario>`: plays a scenario in a real browser, without waiting for real time, and leaves pictures,
// state and logs in .verify/ver/<escenario>/. Without arguments it explains itself.
import { build, draw, save } from './arte/pack.ts';
import { messageOf } from './arte/pictures.ts';
import { USAGE, parseContest, parseOptions, type Contest, type Options } from './ver/options.ts';
import { contra } from './ver/contra.ts';
import { SOFTWARE_GPU } from './ver/browser.ts';
import { ver } from './ver/run.ts';

const argv = process.argv.slice(2),
  clip = argv[0] === 'clip';
let contest: Contest | null;
try {
  contest = clip ? null : parseContest(argv);
} catch (error) {
  refuse(error);
}
// The pictures always show the drawings as they are now, even if nobody packed them. `verify` has just checked that they
// are, which takes as long as packing them.
try {
  if (clip || !(process.env.ARTE_CHECKED || contest?.joins)) {
    const { clips } = await draw();
    const { atlases, files } = await build(clips);
    const changed = save(files);
    if (changed.length > 0) console.log(`dibujos empaquetados: cambia ${changed.join(', ')}`);
    if (clip) {
      const { showClip } = await import('./ver/clip.ts');
      console.log(showClip(argv.slice(1), [...atlases.values()]));
      process.exit(0);
    }
  }
} catch (error) {
  console.error(`error: ${messageOf(error)}`);
  process.exit(1);
}

if (contest) {
  const { ok, text } = await contra(contest);
  console.log(text);
  process.exit(ok ? 0 : 1);
}

let options: Options;
try {
  options = parseOptions(argv);
} catch (error) {
  refuse(error);
}

// CI has no graphics card. Everywhere else, and in every other scenario, software drawing is a failure.
const software = Boolean(process.env.CI) && options.scenario === 'humo';
const { ok, text } = await ver(options, software ? { gpu: SOFTWARE_GPU, acceptSoftware: true } : {});
console.log(text);
process.exit(ok ? 0 : 1);

function refuse(error: unknown): never {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exit(1);
}
