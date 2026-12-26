import { CROPS, ENEMIES, EnemyKind, Ev, Shot, Crop } from '../../packages/shared/src/index.ts';
import { heart } from '../../packages/client/src/entities/beast.ts';
import { cardOf } from '../../packages/client/src/entities/events.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../../packages/client/src/entities/index.ts';
import { PLAYER_CARDS } from '../../packages/client/src/entities/player.ts';
import { isDrawn, type Clip } from '../../packages/client/src/render/clips.ts';

/** One thing that the game shows. */
export interface Look {
  who: string;
  what: string;
  /** Names of its clips. Null if it needs none, and empty if nobody has drawn it. */
  clips: string[] | null;
}

const EVENTS = 'Sucesos';

const ofClip = (clip: Clip): string[] =>
  isDrawn(clip) ? [clip.clip, ...(clip.resting === undefined ? [] : [clip.resting])] : [];
/** What is optional in a card: without it, it is still to be drawn. */
const ofName = (clip: string | null | undefined): string[] | null =>
  clip === null ? null : clip === undefined ? [] : [clip];

/** Everything that the cards give a look to: each state, each thing that goes over them and each event. */
export function looks(): Look[] {
  const all: Look[] = [];
  const add = (who: string, what: string, clips: string[] | null): void => void all.push({ who, what, clips });
  const each = (who: string, clips: Readonly<Record<string, Clip>>): void => {
    for (const [state, clip] of Object.entries(clips)) add(who, state, ofClip(clip));
  };

  each('Jugador', PLAYER_CARDS[0].clips);
  for (const kind of Object.values(EnemyKind)) {
    const { clips, hurt, death } = ENEMY_CARDS[kind],
      { name } = ENEMIES[kind];
    each(name, clips);
    add(name, 'hurt', ofName(hurt.clip));
    add(name, 'death', ofName(death.clip));
  }
  for (const crop of Object.values(Crop)) {
    const { clips, pickup, use } = CROP_CARDS[crop],
      { name } = CROPS[crop];
    each(name, clips);
    add(name, 'pickup', ofClip(pickup));
    add(name, 'use', ofName(use.clip));
  }
  for (const [name, shot] of Object.entries(Shot)) add('Disparos', name, ofClip(SHOT_CARDS[shot].clip));
  add('Corazón', 'beat', ofClip(heart.clip));
  // The death of an enemy is in its card. Of the rest, any crop, enemy or player gives the same card.
  for (const [name, type] of Object.entries(Ev))
    if (type !== Ev.Kill) add(EVENTS, name, ofName(cardOf({ type, x: 0, y: 0, a: 0, target: 0 }).clip));
  return all;
}

/** The table of `pnpm arte faltan`: for each entity, what has no drawing, what has one that will not stay, and the rest. */
export function describeMissing(provisional: ReadonlySet<string>, names: readonly string[], all = looks()): string {
  const drawn = all.filter(({ clips }) => clips !== null) as (Look & { clips: string[] })[];
  const isProvisional = ({ clips }: { clips: string[] }): boolean =>
    clips.some((clip) => provisional.has(clip.split('.')[0]));
  const missing = drawn.filter(({ clips }) => clips.length === 0),
    temporary = drawn.filter(isProvisional);
  const table = [['', 'SIN ANIMACIÓN', 'PROVISIONAL', 'HECHO']];
  for (const [who, own] of Map.groupBy(drawn, (look) => look.who)) {
    const list = (some: Look[]): string => some.map(({ what }) => what).join(' ') || '-';
    const done = own.filter((look) => !missing.includes(look) && !temporary.includes(look));
    table.push([
      who,
      list(own.filter((l) => missing.includes(l))),
      list(own.filter((l) => temporary.includes(l))),
      list(done),
    ]);
  }
  const widths = table[0].map((_, column) => Math.max(...table.map((row) => row[column].length)));
  const lines = table.map((row) =>
    row
      .map((text, column) => text.padEnd(widths[column]))
      .join('  ')
      .trimEnd(),
  );
  const used = new Set(drawn.flatMap(({ clips }) => clips));
  const unused = names.filter((name) => !used.has(name));
  if (unused.length > 0) lines.push(`clips que ninguna ficha usa: ${unused.join(', ')}`);
  const count = (events: boolean): string => {
    const of = (some: Look[]): number => some.filter(({ who }) => (who === EVENTS) === events).length;
    return `${of(missing)} de ${of(drawn)} ${events ? 'sucesos' : 'estados'}`;
  };
  lines.push(`sin animación: ${count(false)} y ${count(true)} · provisionales: ${temporary.length}`);
  return lines.join('\n');
}
