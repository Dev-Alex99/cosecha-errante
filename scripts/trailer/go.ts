import { record } from './record.ts';
import { joinPictures, joinSound } from './join.ts';
import { buildClient } from '../ver/run.ts';
import { shotNamed } from './shots.ts';

// One of the goes of `pnpm trailer`, which has the turn of the machine while it lasts.
const [what, dist, dir, names, how] = process.argv.slice(2);
// It takes a second, and asking for the turn only for this, minutes.
if (what !== 'unir') await buildClient(dist);
if (what === 'planos')
  for (const name of names.split(',')) console.log(await record(shotNamed(name), dist, dir, how !== 'sonido'));
else if (what === 'sonido') console.log(await joinSound(dist, dir));
else console.log(joinPictures(dir));
process.exit(0);
