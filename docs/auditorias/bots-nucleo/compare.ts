/** Matriz de estrategias bajo unas reglas. node compare.ts <original|propuesta> <jugadores> [semillas] [override JSON] */
import { SKILL, f1, many, mean, pad, team, win, type Policy } from './bots.ts';
import { ORIGINAL, PROPOSAL, apply } from './rules.ts';
const which = process.argv[2], n = Number(process.argv[3]), N = Number(process.argv[4] ?? 100);
const R = apply({ ...(which === 'original' ? ORIGINAL : PROPOSAL), ...JSON.parse(process.argv[5] ?? '{}') });
const P = Math.min(R.plots, 6 * n), T = (p: Partial<Policy> = {}) => team(n, { harvest: 'adapt', plots: P, ...p });
const L: [string, Policy[], string?][] = [
  ['Adaptativa (referencia)', T()], ['— habilidad novata', T(), 'novato'], ['— habilidad experta', T(), 'experto'],
  ['Cosecha siempre madura', T({ harvest: 'ripe' })], ['Espera siempre a inquieta', T({ harvest: 'restless' })], ['Deja despertar siempre', T({ harvest: 'awaken' })],
  ['Nunca munición', T({ ammo: 'never' })], ['Munición sin medida', T({ ammo: 'spam' })], ['Todo munición, no alimenta', T({ ammo: 'spam', feed: 'none' })], ['Alimenta lo mínimo', T({ feed: 'min' })],
  ['Sin honda', T({ pebble: false, ammo: 'spam' })], ['Solo 2 parcelas', T({ plots: 2 })], ['Todas las parcelas', T({ plots: 24 })], ['Ignora la granja', T({ plots: 0 })],
  ['Solo maíz', T({ mix: [0] })], ['Solo chile', T({ mix: [1] })], ['Solo calabaza', T({ mix: [2] })], ['Sin maíz', T({ mix: [1, 2] })], ['Sin chile', T({ mix: [0, 2] })], ['Sin calabaza', T({ mix: [0, 1] })],
];
if (n > 1) L.push(['Sin coordinarse (ni parcelas ni comida)', T({ solo: true })], ['Sin repartir parcelas, con turnos de comida', T({ solo: true, turnos: true })], ['1 ausente', [...T().slice(1), ...team(1, { still: true })]], ['1 juega, resto ausente', [...team(1, { harvest: 'adapt', plots: 6 }), ...team(n - 1, { still: true })]],
  ['1 granjero, resto defiende', [T()[0], ...team(n - 1, { heartOnly: true })]]);
const rows: any[] = [['Estrategia', 'Victoria %', 's', 'Vida', 'Caídas', 'D. corazón', 'Hambre', 'Despiertas', 'Honda/cultivo % daño', 'Dado', 'Disparado', 'Sobra', 'Ocio %'], Array(13).fill('---')];
for (const [name, p, sk] of L) { const r = many(p, N, SKILL[sk ?? 'medio']), m = (f: any) => f1(mean(r, f)), S3 = (a: number[]) => a[0] + a[1] + a[2], pe = mean(r, (x) => x.dmgPebble), cr = mean(r, (x) => x.dmgCrop);
  rows.push([name, f1(win(r)), m((x: any) => x.s), m((x: any) => x.hp), m((x: any) => x.downs), m((x: any) => x.heart), m((x: any) => x.starve), m((x: any) => x.awakened), Math.round(100 * pe / (pe + cr || 1)) + '/' + Math.round(100 * cr / (pe + cr || 1)), m((x: any) => S3(x.fed)), m((x: any) => S3(x.used)), m((x: any) => x.stockEnd), m((x: any) => 100 * x.idle)]); }
console.log(`\n### ${which} · ${n} jugador(es) · ${N} semillas\n` + pad(rows));
