// `pnpm romper`: breaks the lines this worktree adds, one at a time and in a copy, and lists what no test notices.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { describe } from './romper/report.ts';
import { joinReports } from './romper/resume.ts';
import { romper, type Options, type Report } from './romper/run.ts';

const USAGE = `uso: pnpm romper [--contra origin/main] [--tope 110] [--semilla 1] [--navegador] [--supervivientes]
                 [--parte 1/4] [archivo[:línea[-línea]] ...]
     pnpm romper --juntar <romper.json> ...
Rompe de una en una las líneas de packages/*/src añadidas desde ese commit, guardadas o no: quita cada sentencia o
propiedad y hace que cada condición se cumpla siempre, nunca o sin una de sus partes. Después ejecuta las pruebas de los
paquetes que pasan por ahí, y las de scripts/ que miran las fichas o graban partidas, y dice qué roturas no nota ninguna. No cambia números ni declaraciones, ni quita
píxeles a los dibujos (art/drawings): eso se ve en las capturas.
--supervivientes sigue donde lo dejó la última vez: solo rompe lo que nadie notó, lo que quedó sin probar y las líneas
nuevas o cambiadas. No vuelve a mirar lo que ya notaba una prueba: si has quitado pruebas, ejecútalo entero.
Con archivos, rompe esas líneas en vez de las añadidas: así compruebas una prueba recién escrita.
--tope son los segundos en total. Si no llega a todas, prueba siempre las primeras del mismo orden, que da --semilla.
--navegador pasa lo que nadie notó por las pruebas que abren el juego en Chrome, unos 12 s cada una: sube el tope.
--parte 1/4 prueba solo la primera de cuatro partes, para repartirlas entre máquinas; --juntar hace de sus informes uno, del
que sigue --supervivientes. En la CI, a mano: gh workflow run romper.yml -f rama=<rama>.
Trabaja en copias dentro de .verify/: sigue editando mientras tanto. No toca tu worktree, tampoco si lo interrumpes.`;

const REPORT = '.verify/romper.json';

/** What to do, or the reports to join. */
function read(): Options | Report[] {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      contra: { type: 'string', default: 'origin/main' },
      tope: { type: 'string', default: '110' },
      semilla: { type: 'string', default: '1' },
      navegador: { type: 'boolean', default: false },
      supervivientes: { type: 'boolean', default: false },
      parte: { type: 'string' },
      juntar: { type: 'boolean', default: false },
      ayuda: { type: 'boolean', default: false },
    },
  });
  if (values.ayuda) {
    console.log(USAGE);
    process.exit(0);
  }
  if (values.juntar) {
    if (positionals.length === 0) throw new Error('--juntar: di qué informes');
    return positionals.map((file) => JSON.parse(readFileSync(file, 'utf8')) as Report);
  }
  const whole = (value: string, min: number, max: number, what: string): number => {
    const n = Number(value);
    if (!/^\d+$/.test(value) || n < min || n > max)
      throw new Error(`${what}: "${value}" no vale; usa un entero de ${min} a ${max}`);
    return n;
  };
  const last =
    values.supervivientes && existsSync(REPORT) ? (JSON.parse(readFileSync(REPORT, 'utf8')) as Report) : null;
  // One from before this option existed does not say what was left.
  if (values.supervivientes && !(last && 'untried' in last))
    throw new Error('no hay una ejecución anterior de la que seguir: empieza sin --supervivientes');
  const share = values.parte === undefined ? null : /^([1-9]\d?)\/([1-9]\d?)$/.exec(values.parte);
  if (values.parte !== undefined && !(share && Number(share[1]) <= Number(share[2])))
    throw new Error(`--parte: "${values.parte}" no vale; usa, por ejemplo, 1/4`);
  // What was left is shared out in another way as soon as the code changes.
  if (share && last) throw new Error('--parte no vale con --supervivientes');
  return {
    ...(last ? { last } : {}),
    ...(share ? { part: { n: Number(share[1]), of: Number(share[2]) } } : {}),
    against: values.contra,
    places: positionals,
    cap: whole(values.tope, 10, 3600, '--tope'),
    seed: whole(values.semilla, 0, 1_000_000, '--semilla'),
    browser: values.navegador,
  };
}

function fail(error: unknown, help = ''): never {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}${help}`);
  process.exit(1);
}

let options: Options | Report[];
try {
  options = read();
} catch (error) {
  fail(error, `\n\n${USAGE}`);
}
const report = await (
  Array.isArray(options) ? Promise.resolve(options).then(joinReports) : romper(options, (line) => console.log(line))
).catch(fail);
console.log(describe(report, Array.isArray(options) ? null : options.seed));
if (report.results.length + report.untried.length === 0) process.exit(0);
mkdirSync('.verify', { recursive: true });
writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`todas, con la prueba que notó cada una, en ${REPORT}`);
