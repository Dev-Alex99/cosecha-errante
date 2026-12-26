/** ¿Cuánto hay que suavizar las noches para gente nueva? node novatos.ts [semillas] */
import { SKILL, f1, many, pad, team, win } from './bots.ts';
import { PROPOSAL, apply } from './rules.ts';
const N = Number(process.argv[2] ?? 60), rows: any[] = [['noches ×', '1 novato', '2', '3', '4', '1 medio', '2', '3', '4'], Array(9).fill('---')];
for (const k of [1, 0.75, 0.5]) { apply({ ...PROPOSAL, nightN: PROPOSAL.nightN!.map((x) => x * k) }); rows.push([k, ...(['novato', 'medio'].flatMap((s) => [1, 2, 3, 4].map((n) => f1(win(many(team(n, { harvest: 'adapt', plots: Math.min(12, 6 * n) }), N, SKILL[s]))))))]); }
console.log(pad(rows));
