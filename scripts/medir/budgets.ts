/** What a measure may be, here and in CI, which draws by software on a slower machine. Null: there it says nothing. */
export interface Limit {
  max: number;
  ci: number | null;
}

/** The one that applies. Without a second argument, that of the machine it runs on. */
export const limitOf = ({ max, ci }: Limit, inCI = Boolean(process.env.CI)): number | null => (inCI ? ci : max);

/** Written so that NaN, a measure that went wrong, fails. */
export const within = (value: number, limit: number | null): boolean => limit === null || value <= limit;

/** A result fails when it is over `max`, and with `--ci`, over `ci`. */
export interface Budget extends Limit {
  label: string;
  unit: string;
}

/**
 * From the client audit of 2026-12-26, except where it says otherwise. The load is the scenario `estres` at 1080p.
 */
export const BUDGETS = {
  /**
   * With --ci, in ms of the machine of the project, whatever the one that measures: see `FIXED_MS`. On 2026-12-30, in ten
   * machines of CI with nothing else to do, four times each: from 0.7 to 1.7. By the clock, from 1.0 to 2.3, and from 9 to
   * 20 when they were running the tests of the browser as well.
   */
  cpu: { label: 'CPU por cuadro, p95', unit: 'ms', max: 4, ci: 4 },
  /**
   * Leaves 60 fps to a graphics card three times slower than the one the report names. The median, because the desktop
   * uses the same card and the p95 changes a lot from one run to the next. Ours, not from the audit.
   */
  image: { label: 'CPU + GPU por cuadro, mediana', unit: 'ms', max: 5, ci: null },
  /** From #134: also while the next biome arrives and goes to the graphics card. Nobody measures it in CI. */
  crossing: { label: 'de un bioma a otro, el cuadro más largo', unit: 'ms', max: 16, ci: null },
  /**
   * From #170: what is left of a frame at 60 Hz, 16.7 ms, once the game has worked out its own, which can take 4 (`cpu`).
   * With more than this in one go, a frame is lost.
   */
  arrival: { label: 'llega un bioma: lo más que para el juego', unit: 'ms', max: 12, ci: null },
  /** From #204: as `arrival`, for each part of the pass, of a boss or of the village, in the middle of a full night. */
  approach: { label: 'llega una parte: lo más que para el juego', unit: 'ms', max: 12, ci: null },
  /**
   * From #160: a journey goes through three biomes, and the next bosses need that memory. Each one is about 3 MB: what is
   * allowed is only that the next one has bigger drawings.
   */
  kept: { label: 'tarjeta gráfica: lo que queda del bioma anterior', unit: 'MB', max: 0.5, ci: null },
  draws: { label: 'llamadas de dibujo, máximo', unit: '', max: 12, ci: 12 },
  /**
   * On 2026-12-31 it went down from 4.8 to 3.1, and in the volcano from 5.1 to 3.5 at most. A fifth shape in the scene
   * (`Layers`) adds 2. Ours: the audit said 8.
   */
  garbage: { label: 'basura', unit: 'MB/s', max: 4, ci: 4 },
  /** From #106: the same, with two fingers on the screen and the buttons under them. */
  touchCpu: { label: 'con los dedos, CPU por cuadro, p95', unit: 'ms', max: 4, ci: 4 },
  touchGarbage: { label: 'con los dedos, basura', unit: 'MB/s', max: 4, ci: 4 },

  /** From #120. The game gives between 0.1 and 0.4, and a leak of 2 adds as much: see `readHeap` and `keptThrough`. */
  leakedMemory: { label: 'fuga de memoria por reinicio', unit: 'kB', max: 2, ci: 2 },
  leakedListeners: { label: 'oyentes que quedan tras reiniciar', unit: '', max: 0, ci: 0 },
  leakedNodes: { label: 'nodos del DOM que quedan', unit: '', max: 0, ci: 0 },
  leakedSprites: { label: 'sprites que quedan', unit: '', max: 5, ci: 5 },

  /**
   * What the menu waits for. From #190, when what only a game needs left it at 127: with 140 there is room for what the
   * menu itself may still show, and not for something of a game to come back without anybody noticing.
   */
  code: { label: 'código, estilos y fuente del menú', unit: 'kB', max: 140, ci: 140 },
  /**
   * What nobody plays without: the menu and the part `play`, together, so that moving something from one to the other does
   * not hide that whoever plays waits more. From #190: it was 158, and the journey in stages and the village have to fit.
   * Before the code came in parts (#171) it was going to be 200, and until the font was cut (#255), 170.
   */
  playable: { label: 'código hasta poder jugar', unit: 'kB', max: 162, ci: 162 },
  /** From #171. Each file of `src/parts/`, by its name, and what paints the biomes apart, which comes with the first one. */
  'part:play': { label: 'código de la partida', unit: 'kB', max: 40, ci: 40 },
  /**
   * Only whoever plays without a server downloads it, and after the menu. It was 8: from #204 it also has the rules, which
   * weighed on everybody else. And it was 14: with #163 those are of two bosses with three phases each, and of the village.
   * And 16, until #161: 16.3 with a third boss, the Queen who comes back and the village that is kept (#212).
   * And 18, until the workshop (#246): 18.1 with its first two upgrades. The other four and the onion (#236) are rules too.
   * And 20, until the inn (#262): 20.4 with its two guests. Every new rule falls here, so in #282 it was agreed that the
   * first one that needed it would leave room for the next ones too.
   */
  'part:solo': { label: 'código del modo solo', unit: 'kB', max: 24, ci: 24 },
  /**
   * From #204. One silhouette for each entity that is not in the first pack: a boss is 0.3. It was 4, and full with the
   * three bosses (#161): there was no room for one more thing that any of them does, such as those of #228.
   */
  'part:outlines': { label: 'código de las siluetas', unit: 'kB', max: 5, ci: 5 },
  /**
   * It comes once the menu is there, and nobody waits for it. It was 14, and on 2026-12-31 it got there with the journey in
   * stretches (#160). What is only heard at the pass would not fit in that part either: with 16 there is room for the
   * other biomes, their bosses and the village.
   */
  'part:sound': { label: 'código del sonido', unit: 'kB', max: 16, ci: 16 },
  'part:choices': { label: 'código de lo que se elige y se construye', unit: 'kB', max: 5, ci: 5 },
  /** With #102, their styles, which the menu used to wait for: with that, `playable` has room again. */
  'part:cards': { label: 'código y estilos de las cartas', unit: 'kB', max: 4, ci: 4 },
  'part:letters': { label: 'código de las letras y las flores', unit: 'kB', max: 3, ci: 3 },
  /**
   * It was 4, and #269 left it at a few bytes from there: a build in which none of it had changed went over, only with the
   * names of what it imports (#305).
   */
  'part:map': { label: 'código del mapa del viaje', unit: 'kB', max: 4.5, ci: 4.5 },
  /** From #154. It comes with the menu, and until then the room is a window. */
  'part:room': { label: 'código de la sala', unit: 'kB', max: 4, ci: 4 },
  /** From #333. What grows on the shell while nobody plays. It comes with the menu, and nobody waits for it. */
  'part:yard': { label: 'código de la granja del menú', unit: 'kB', max: 3, ci: 3 },
  /** From #154. What there is to read or to move in the menu and in the pause: until it arrives they are windows. */
  'part:pages': { label: 'código de las páginas del menú', unit: 'kB', max: 3, ci: 3 },
  /**
   * It was 8: from the review of #238 it brings also what keeps the keys of the game from choosing anything, and who is in
   * the room without having played. Nobody waits for it: it comes long after the first seconds.
   */
  'part:end': { label: 'código del final del viaje', unit: 'kB', max: 9, ci: 9 },
  /** From #236. Only whoever has a seedhouse asks for it, and the room had no room for it. */
  'part:seeds': { label: 'código y estilos de las semillas', unit: 'kB', max: 3, ci: 3 },
  /**
   * It was 12. With #269 each biome says how its days end and begin, and that left no room: as with the map, the names of
   * what it imports were enough for a build without changes here to go over (#305).
   */
  'part:lands': { label: 'código de los biomas', unit: 'kB', max: 13, ci: 13 },
  'part:waking': { label: 'código de lo que despierta', unit: 'kB', max: 3, ci: 3 },
  'part:guide': { label: 'código de la guía', unit: 'kB', max: 11, ci: 11 },
  /** It was 2: from #204 it brings also what is said there, and warns of the assaults. */
  'part:pass': { label: 'código del paso', unit: 'kB', max: 4, ci: 4 },
  /**
   * From #164. It was 2 while there was only a drawing for each level. Now the buildings go up piece by piece, there are
   * people, and the beast lays the way there. Nobody waits for it. Those of #166 are only cards, which weigh little.
   * And 7, until the inn (#262): 6.980 before it and 6.991 with it, and the names of the files alone move it by 0.03, so
   * what fitted here did not in CI. What is only of the inn comes in `part:guests`.
   */
  'part:village': { label: 'código del pueblo', unit: 'kB', max: 7.5, ci: 7.5 },
  /** What the light does when a day ends and when a night does. */
  'part:twilight': { label: 'código del anochecer y el amanecer', unit: 'kB', max: 4, ci: 4 },
  /** From #226. The one of the village had no room for what happens at home meanwhile. */
  'part:vigil': { label: 'código de la vela de las plantas', unit: 'kB', max: 3, ci: 3 },
  /** The eye that the beast opens in the dark, from the village to the next land. */
  'part:eye': { label: 'código del ojo de la bestia', unit: 'kB', max: 2, ci: 2 },
  /** From #236. All that only whoever carries onions needs: what wakes up, its tears, its sounds and its silhouettes. */
  'part:onion': { label: 'código de la cebolla', unit: 'kB', max: 3, ci: 3 },
  /** From #246. What its upgrades make different on the screen, once the workshop stands. The other four go here too. */
  'part:crafts': { label: 'código de lo que hace el taller', unit: 'kB', max: 4, ci: 4 },
  /** From #262. What is seen on whoever has something of the workshop or of the inn: with either of them. It was in `crafts`. */
  'part:gear': { label: 'código de lo que se lleva encima', unit: 'kB', max: 1.5, ci: 1.5 },
  /** From #262. Once the inn stands: how it is raised, who keeps it, and what is seen and heard of what each guest does. */
  'part:guests': { label: 'código de la posada y de quienes se hospedan', unit: 'kB', max: 4, ci: 4 },
  /** From #262. How a hat that the group has won comes up at the village, and which ones bloom on the tree of the ending. */
  'part:honours': { label: 'código de los sombreros que se ganan', unit: 'kB', max: 2, ci: 2 },
  /** From #262. The line of the room that says who each one goes as, and the page where it is chosen with the hats. */
  'part:who': { label: 'código de la página de quién es cada uno', unit: 'kB', max: 6, ci: 6 },
  /** That of each boss brings all of it, also its card: play does not grow with one more. This one was 3, without its card. */
  'part:boss': { label: 'código de los jefes y de la Reina', unit: 'kB', max: 4, ci: 4 },
  /**
   * From #332, and it only comes with a boss: its life as a root, with its styles, what is said at the edges and at the
   * foot meanwhile, and the room that the camera leaves for its head.
   */
  // At 5,995 bytes of 6,000 the names of the files that it imports were enough to go over it: 6.5 was agreed in #332.
  'part:bane': { label: 'código de la vida de los jefes', unit: 'kB', max: 6.5, ci: 6.5 },
  /**
   * With #102: what is said of both Queens, which part of came with `play` without anybody noticing. It was 3, until the
   * one of the forest could mend her gown (#228).
   */
  'part:queen': { label: 'código de lo común a las dos Reinas', unit: 'kB', max: 4, ci: 4 },
  /** From #161: what she does without her gown, with the sounds of both Queens. */
  'part:fury': { label: 'código de la Reina sin vestido', unit: 'kB', max: 5, ci: 5 },
  'part:ember': { label: 'código que solo usa el Rescoldo', unit: 'kB', max: 4, ci: 4 },
  /**
   * A whole boss with its three phases, and its sounds. It was 4, and fitted by so little that a build in which none of
   * it had changed went over (#222).
   */
  'part:hunger': { label: 'código que solo usa el Hambre Blanca', unit: 'kB', max: 5, ci: 5 },
  /**
   * From #155: what tells the scene that opens the game, with its sounds. Only whoever sees it downloads it. It was 12
   * until what it shares with those of the end became `hill`.
   */
  'part:entrance': { label: 'código de la escena de entrada', unit: 'kB', max: 7, ci: 7 },
  /** From #148: the beast seen from beside it, which the scene that opens the game and those of its end have in common. */
  'part:hill': { label: 'código de la bestia de lado', unit: 'kB', max: 7, ci: 7 },
  /** From #148: how a journey ends, before the tree that tells it. It comes after the first night, and nobody waits for it. */
  'part:epilogue': { label: 'código de las escenas del final', unit: 'kB', max: 5, ci: 5 },
  /** From #105. Only whoever presses a button of a gamepad downloads it, in the menu or in the middle of a game. */
  'part:gamepad': { label: 'código y estilos del mando', unit: 'kB', max: 9, ci: 9 },
  /** From #106. Only whoever touches the screen downloads it: with the menu, if they have nothing else to play with. */
  'part:touch': { label: 'código y estilos de los dedos', unit: 'kB', max: 7, ci: 7 },
  'part:worker': { label: 'código que pinta los biomas aparte', unit: 'kB', max: 11, ci: 11 },
  /** From #96: the first pack of drawings, and each one of the rest (`PACKS`), which are asked for when a game starts. */
  art: { label: 'arte al empezar', unit: 'kB', max: 75, ci: 75 },
  pack: { label: 'arte después, la parte más grande', unit: 'kB', max: 100, ci: 100 },
  /**
   * From #155. With #148 those of the end have the same ones: a game asks for them after its first night. The memory that
   * they take is let go when each of them is over.
   */
  scene: { label: 'arte de las escenas', unit: 'kB', max: 110, ci: 110 },
  /**
   * Also what nobody waits for: `code` and `playable` are what somebody does. From #204, a boss, the village or the pass
   * are not in it: each one is asked for as the beast gets close to it (coming.ts). It was 440, and went down to 407.
   */
  initial: { label: 'descarga inicial', unit: 'kB', max: 420, ci: 420 },
  /**
   * From #66. What the first night needs has to be there before it falls, also with a slow connection. The music and the
   * ambience, which come in when they arrive, do not count.
   */
  firstNight: { label: 'sonido de la primera noche', unit: 'kB', max: 500, ci: 500 },
  /** Set by the owner. Every game that reaches its end needs all of it. */
  audio: { label: 'sonido de una partida corriente', unit: 'kB', max: 1700, ci: 1700 },
  /** From #97, for the boss. The owner has not said how much it may be. Until then, none: it would be over the 1,700. */
  rareAudio: { label: 'sonido que solo oyen algunas partidas', unit: 'kB', max: 0, ci: 0 },

  /** The rest, from the results of #12. */
  delay: { label: 'red 150 ±30 ms: retraso de cada orden', unit: 'ms', max: 135, ci: 135 },
  uneven: { label: 'red sin pérdida: a tirones para los demás', unit: '%', max: 1, ci: 1 },
  unevenLossy: { label: 'red con pérdida o cortes: a tirones', unit: '%', max: 35, ci: 35 },
  recovery: { label: 'corte de 300 ms: vuelve a la normalidad', unit: 's', max: 5, ci: 5 },
  drift: { label: 'reloj 0,2% rápido: retraso en 3 min', unit: 'ms', max: 33, ci: 33 },
  cheat: { label: 'ventaja por enviar órdenes de más', unit: '%', max: 1, ci: 1 },
} as const satisfies Record<string, Budget>;

export type BudgetName = keyof typeof BUDGETS;
/** Those of the code that arrives apart. */
export type PartName = Extract<BudgetName, `part:${string}`>;
export const PART_NAMES = (Object.keys(BUDGETS) as BudgetName[]).filter((name): name is PartName =>
  name.startsWith('part:'),
);
export type Measures = Partial<Record<BudgetName, { value: number; note?: string }>>;

export interface Verdict extends Budget {
  name: BudgetName;
  value: number;
  note?: string;
  limit: number | null;
  ok: boolean;
}

export function judge(measures: Measures, ci: boolean): Verdict[] {
  return (Object.keys(BUDGETS) as BudgetName[]).flatMap((name) => {
    const measure = measures[name];
    if (!measure) return [];
    const budget: Budget = BUDGETS[name];
    const limit = limitOf(budget, ci);
    return [{ ...budget, ...measure, name, limit, ok: within(measure.value, limit) }];
  });
}
