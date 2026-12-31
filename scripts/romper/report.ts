import type { Report, Result, Verdict } from './run.ts';

const WIDTH = 100;

const place = ({ file, line }: Result): string => `${file}:${line}`;
const cut = (code: string): string => (code.length > WIDTH ? `${code.slice(0, WIDTH - 1)}…` : code);

function list(title: string, results: Result[], note: (r: Result) => string = () => ''): string[] {
  if (results.length === 0) return [];
  const sorted = results.toSorted((a, b) => (a.file === b.file ? a.start - b.start : a.file < b.file ? -1 : 1));
  return ['', title, ...sorted.map((r) => `  ${place(r)}  ${r.what}: ${cut(r.code)}${note(r)}`)];
}

/** One line per file, with the places together: nobody reads them one by one. */
function places(title: string, results: Result[]): string[] {
  if (results.length === 0) return [];
  const byFile = Map.groupBy(results, ({ file }) => file);
  const rows = [...byFile]
    .toSorted(([a], [b]) => (a < b ? -1 : 1))
    .map(([file, all]) => {
      const lines = [...new Set(all.map(({ line }) => line))].toSorted((a, b) => a - b);
      return `  ${file}: ${lines.join(', ')}`;
    });
  return ['', title, ...rows];
}

export function describe({ results, untried, kept, browsed, seconds }: Report, seed: number | null): string {
  if (results.length + untried.length === 0)
    return 'ok nada que romper: ni sentencias ni condiciones añadidas en packages/*/src';
  const of = <K extends Verdict['is']>(is: K): Result[] => results.filter(({ verdict }) => verdict.is === is);
  const [noticed, rejected, hung, survived, unrun, unknown] = (
    ['noticed', 'rejected', 'hung', 'survived', 'unrun', 'unknown'] as const
  ).map(of);
  const late = noticed.filter(({ verdict }) => verdict.is === 'noticed' && verdict.late).length;
  const why = ({ verdict }: Result): string => ('why' in verdict ? `  (${verdict.why.split('\n')[0]})` : '');
  const count = (n: number, what: string): string => `  ${String(n).padStart(4)}  ${what}`;
  const [tried, rest] = [results.length - kept, untried.length];
  return [
    ...list('SOBREVIVEN: las pruebas pasan por ahí y ninguna lo nota', survived),
    ...places('SIN EJECUTAR: ninguna prueba pasa por estas líneas', unrun),
    ...list('SE CUELGAN: compruébalo a mano', hung, why),
    ...list('SIN VEREDICTO: las pruebas no llegaron a ejecutarse', unknown, why),
    '',
    `probadas ${tried} de ${tried + rest} roturas en ${seconds.toFixed(0)} s${seed === null ? '' : ` · semilla ${seed}`}` +
      (rest > 0 ? ` · faltan ${rest}: sigue con --supervivientes, o sube --tope` : ''),
    ...(kept > 0 ? [`no se repiten ${kept} que la última vez notaba una prueba o no compilaban; con ellas:`] : []),
    count(noticed.length, `las nota una prueba${late > 0 ? ` (${late}, porque no terminó a tiempo)` : ''}`),
    count(survived.length, 'sobreviven'),
    count(unrun.length, 'sin ejecutar'),
    count(rejected.length, 'no compilan: no cuentan como detectadas'),
    ...(hung.length > 0 ? [count(hung.length, 'se cuelgan')] : []),
    ...(unknown.length > 0 ? [count(unknown.length, 'sin veredicto')] : []),
    ...(browsed === null
      ? []
      : [`de las que nadie notaba, ${browsed.tried} de ${browsed.of} pasaron también por el navegador`]),
  ].join('\n');
}
