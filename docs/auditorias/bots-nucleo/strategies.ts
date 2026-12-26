/** Matriz estrategia x jugadores. node strategies.ts <jugadores> [semillas] [semillasUmbral] [habilidad] */
import { SKILL, f1, many, mean, pad, team, threshold, win, type Policy } from './bots.ts';
const n = Number(process.argv[2] ?? 1), seeds = Number(process.argv[3] ?? 200), ts = Number(process.argv[4] ?? 40), sk = SKILL[process.argv[5] ?? 'medio'];
const T = (p: Partial<Policy>) => team(n, p);
const L: [string, Policy[]][] = [
  ['Equilibrada (cosecha ya, munición si rinde)', T({})],
  ['Nunca munición (honda + comida)', T({ ammo: 'never' })],
  ['Todo munición, nunca alimenta', T({ ammo: 'spam', feed: 'none' })],
  ['Munición sin medida + alimenta', T({ ammo: 'spam' })],
  ['Solo cultivos, sin honda', T({ pebble: false, ammo: 'spam' })],
  ['Espera a inquieta (x2)', T({ harvest: 'restless' })],
  ['Deja despertar (x3)', T({ harvest: 'awaken' })],
  ['Alimenta lo mínimo', T({ feed: 'min' })],
  ['Monocultivo maíz', T({ mix: [0] })],
  ['Monocultivo chile', T({ mix: [1] })],
  ['Monocultivo calabaza', T({ mix: [2] })],
  ['Solo 2 parcelas, sin munición', T({ plots: 2, mix: [2], ammo: 'never' })],
  ['Solo 2 parcelas de calabaza', T({ plots: 2, mix: [2] })],
  ['Ignora la granja (alimenta con lo que cae)', T({ plots: 0 })],
  ['Solo honda: ni granja ni comida', T({ plots: 0, feed: 'none', ammo: 'never', heartOnly: true })],
  ['Ni honda ni munición (pacifista)', T({ pebble: false, ammo: 'never' })],
  ['Todos ausentes', T({ still: true })],
];
if (n > 1) { L.push(['1 ausente', [...team(n - 1), ...team(1, { still: true })]]); L.push(['1 juega, resto ausente', [...team(1), ...team(n - 1, { still: true })]]);
  L.push(['Especialistas: 1 granjero, resto defiende', [...team(1), ...team(n - 1, { heartOnly: true })]]); }
const rows: (string | number)[][] = [['Estrategia', 'Victoria %', 'Umbral', 's', 'Vida bestia', 'Caídas', 'Daño corazón', 'Hambre', 'Comidas', 'Despiertas', 'Daño honda', 'Daño cultivo', 'Daño planta', 'Dado (n)', 'Disparado (n)', 'Sobra (comida)', 'Ocio %']];
for (const [name, p] of L) {
  const r = many(p, seeds, sk), m = (f: any) => f1(mean(r, f)), sum = (a: number[]) => a[0] + a[1] + a[2];
  rows.push([name, f1(win(r)), ts ? threshold(p, ts, sk).toFixed(2) : '-', m((x: any) => x.s), m((x: any) => x.hp), m((x: any) => x.downs), m((x: any) => x.heart), m((x: any) => x.starve), m((x: any) => x.eaten), m((x: any) => x.awakened),
    m((x: any) => x.dmgPebble), m((x: any) => x.dmgCrop), m((x: any) => x.dmgPlant), m((x: any) => sum(x.fed)), m((x: any) => sum(x.used)), m((x: any) => x.stockEnd), m((x: any) => x.idle * 100)]);
}
console.log(`\n### ${n} jugador(es), ${seeds} semillas, habilidad ${process.argv[5] ?? 'medio'}\n` + pad([rows[0], rows[0].map(() => '---'), ...rows.slice(1)]));
