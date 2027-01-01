import { SIGHT_NAMES, type Sight } from './color.ts';
import { HARD, type Legibility } from './measure.ts';
import { DUSK, HALF_DUSK, type Results } from './run.ts';

type Four = Readonly<Record<Sight, number>>;
const all = (n: number): Four => ({ normal: n, protanopia: n, deuteranopia: n, tritanopia: n });

/**
 * What the game gave with the first drawings, plus a little: what moves changes the count by one or two from one
 * version to the next. It is never worse than the prototype (docs/arte/luz-nocturna.md).
 */
export const LIMITS = {
  /** How many enemies may be hard to see, of the 37 of noche-48 and the 48 of pelea-48 on the screen. */
  night: { normal: 0, protanopia: 3, deuteranopia: 0, tritanopia: 0 },
  fight: { normal: 0, protanopia: 5, deuteranopia: 1, tritanopia: 1 },
  onions: all(0),
  /** By day the drawings themselves are what is hard to see: from this moment on, the light answers for it. */
  dusk: { fromMs: 1000, normal: 0, protanopia: 6, deuteranopia: 1, tritanopia: 1 },
  /** Of the ones of `WASPS`, at any moment from that one on. */
  wasps: all(0),
  /** At the worst moment of a dawn, how many more than at the worst one of later that day: each biome has its own ones. */
  dawn: 4,
  /** The least a warning may differ from the floor. */
  warning: { day: all(30), night: all(45) },
  /** The least that the lava may differ from the floor of the volcano, before it comes up and afterwards. */
  lava: { warns: all(45), pool: all(30) },
  /** The same for either of those warnings under the tears of an onion. */
  mist: all(30),
  /** The least that a breath of ice may differ from the snow, and the one who breathes it. */
  ice: { warns: all(45), night: all(20), day: all(30) },
  /** The least that the ring of the team's own pumpkin may differ from the lines of an enemy blow. */
  wick: all(20),
  /** The least the outline of a player may differ from the floor by day. Over a bright one it is all there is to see. */
  players: { any: all(10), bright: all(25) },
  /** The same as a warning of the night, also by day: it has to be found at a glance. */
  sight: all(45),
  shimmer: { camera: 0.01, walking: 0.1 },
  /** With four lights added up it was 53. */
  together: 30,
} as const;

export interface Verdict {
  /** Null when it is only there to be read. */
  ok: boolean | null;
  label: string;
  /** For everyone else, and for each type of colour blindness, in the order of `SIGHT_NAMES`. Or a single value. */
  values: string[];
}

const hard = (label: string, seen: Record<Sight, Legibility>, limits: Four): Verdict => ({
  ok: SIGHT_NAMES.every((sight) => seen[sight].hard <= limits[sight]),
  label,
  values: SIGHT_NAMES.map((s) => `${seen[s].hard} (máx. ${limits[s]}) · ${seen[s].median.toFixed(0)}`),
});
const contrast = (label: string, seen: Four, limits: Four): Verdict => ({
  ok: SIGHT_NAMES.every((sight) => seen[sight] >= limits[sight]),
  label,
  values: SIGHT_NAMES.map((s) => `${seen[s].toFixed(0)} (mín. ${limits[s]})`),
});
const percent = (label: string, value: number, limit: number): Verdict => ({
  // Written so that NaN, a measure that went wrong, fails.
  ok: value <= limit,
  label,
  values: [`${value.toFixed(2)}% (máx. ${limit}%)`],
});

export function judge(
  { legibility, wasps, dawn, warning, turning, lava, ice, lane, players, sight, shimmer, lit, wick }: Partial<Results>,
  bright = false,
): Verdict[] {
  const out: Verdict[] = [];
  if (legibility) {
    const { night, last, fight, onions, dusk } = legibility;
    out.push(hard(`noche-48, de ${night.normal.of}`, night, LIMITS.night));
    out.push(hard(`la última noche, de ${last.normal.of}`, last, LIMITS.night));
    out.push(hard(`pelea-48, de ${fight.normal.of}`, fight, LIMITS.fight));
    out.push(hard(`cebollas despiertas, de ${onions.normal.of}`, onions, LIMITS.onions));
    dusk.forEach((seen, i) => {
      const ms = (i + 1) * DUSK.every;
      const verdict = hard(`anochecer, ${(ms / 1000).toFixed(2)} s`, seen, LIMITS.dusk);
      out.push(ms < LIMITS.dusk.fromMs ? { ...verdict, ok: null } : verdict);
    });
  }
  if (wasps) {
    const late = wasps.slice(LIMITS.dusk.fromMs / HALF_DUSK.every - 1);
    const worst = (sight: Sight): Legibility => ({
      hard: Math.max(...late.map((seen) => seen[sight].hard)),
      median: Math.min(...late.map((seen) => seen[sight].median)),
      of: late[0][sight].of,
    });
    const seen = Object.fromEntries(SIGHT_NAMES.map((sight) => [sight, worst(sight)])) as Record<Sight, Legibility>;
    out.push(hard(`avispas al anochecer, de ${seen.normal.of}`, seen, LIMITS.wasps));
  }
  if (dawn) {
    const worst = SIGHT_NAMES.map((sight) => {
      const [rises, day] = [dawn.rises, dawn.day].map((seen) => Math.max(...seen.map((one) => one[sight].hard)));
      return { rises, most: day + LIMITS.dawn };
    });
    out.push({
      ok: worst.every(({ rises, most }) => rises <= most),
      label: `amanecer, en el peor momento, de ${dawn.day[0].normal.of}`,
      values: worst.map(({ rises, most }) => `${rises} (máx. ${most})`),
    });
  }
  if (warning) {
    out.push(contrast('aviso contra el suelo, de día', warning.day, LIMITS.warning.day));
    out.push(contrast('aviso contra el suelo, de noche', warning.night, LIMITS.warning.night));
    out.push(contrast('aviso contra el suelo, la última noche', warning.last, LIMITS.warning.night));
  }
  if (turning) {
    // Where the light has not gone yet, the floor is as by day.
    out.push(contrast('aviso contra el suelo, mientras anochece', turning.falls, LIMITS.warning.day));
    out.push(contrast('aviso contra el suelo, mientras amanece', turning.rises, LIMITS.warning.day));
  }
  if (lava) {
    out.push(contrast('lava que va a salir, contra el suelo', lava.warns, LIMITS.lava.warns));
    out.push(contrast('lava contra el suelo', lava.pool, LIMITS.lava.pool));
    out.push(contrast('lava que va a salir, con llanto encima', lava.mist, LIMITS.mist));
    out.push(contrast('lava que va a salir, bajo llanto que riega', lava.soak, LIMITS.mist));
  }
  if (ice) {
    out.push(contrast('bancal que se va a helar, contra la nieve', ice.warns, LIMITS.ice.warns));
    out.push(contrast('bancal que se va a helar, con llanto encima', ice.mist, LIMITS.mist));
    out.push(contrast('bancal que se va a helar, bajo llanto que riega', ice.soak, LIMITS.mist));
    out.push(contrast('el Hambre Blanca contra la nieve, de noche', ice.night, LIMITS.ice.night));
    out.push(contrast('el Hambre Blanca contra la nieve, a plena luz', ice.day, LIMITS.ice.day));
  }
  if (lane) {
    out.push(contrast('camino de la Reina, última noche del bosque', lane.forest, LIMITS.warning.night));
    out.push(contrast('camino de la Reina, última noche del volcán', lane.volcano, LIMITS.warning.night));
  }
  if (wick) out.push(contrast('anillo de la calabaza de mecha contra un golpe enemigo', wick, LIMITS.wick));
  if (players)
    out.push(contrast('jugadores contra el suelo, de día', players, LIMITS.players[bright ? 'bright' : 'any']));
  if (sight) {
    out.push(contrast('mira del mando de día, en el bosque', sight.forest, LIMITS.sight));
    out.push(contrast('mira del mando de día, en el volcán', sight.volcano, LIMITS.sight));
    out.push(contrast('mira del mando de día, en el hielo', sight.ice, LIMITS.sight));
  }
  if (shimmer) {
    out.push(percent('hormigueo, se mueve la cámara', shimmer.camera, LIMITS.shimmer.camera));
    out.push(percent('hormigueo, anda el jugador', shimmer.walking, LIMITS.shimmer.walking));
  }
  if (lit) {
    out.push(
      percent(`suelo como de día con 4 juntos (con 1, ${lit.alone.toFixed(0)}%)`, lit.together, LIMITS.together),
    );
    out.push(percent('suelo como de día con 4 juntos, última noche', lit.last, LIMITS.together));
  }
  return out;
}

export const EXPLAIN = `Enemigos difíciles de ver (ΔE < ${HARD} contra el fondo) y ΔE mediana.`;
