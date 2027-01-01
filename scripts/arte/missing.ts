import {
  BOONS,
  CROPS,
  ENEMIES,
  EnemyKind,
  Ev,
  Shot,
  Crop,
  UPGRADES,
  type BoonId,
} from '../../packages/shared/src/index.ts';
import {
  BEAST_CLIPS,
  BEAST_GESTURES,
  CROWN,
  DUST,
  STEP,
  beast,
  heart,
} from '../../packages/client/src/entities/beast.ts';
import { emberSlam } from '../../packages/client/src/entities/enemies/ember-colossus.ts';
import { queenSlam } from '../../packages/client/src/entities/enemies/nest-queen.ts';
import { hungerSlam } from '../../packages/client/src/entities/enemies/white-hunger.ts';
import { ENDINGS, cardOf } from '../../packages/client/src/entities/events.ts';
import { BOON_CARDS, UPGRADE_CARDS, type OfferedId } from '../../packages/client/src/entities/gifts.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../../packages/client/src/entities/index.ts';
import '../../packages/client/test/all-cards.ts';
import { CRADLE } from '../../packages/client/src/entities/upgrades/patience.ts';
import { BED } from '../../packages/client/src/entities/land.ts';
import { PASS_CLIPS } from '../../packages/client/src/entities/gate.ts';
import { CLIMB, pass } from '../../packages/client/src/entities/passing.ts';
import type { Act, DeedCard } from '../../packages/client/src/entities/card.ts';
import { FLOWERS, RICH, VIGOR } from '../../packages/client/src/entities/land.ts';
import { JUST_IN_TIME, SAVED, WAKING } from '../../packages/client/src/entities/waking.ts';
import {
  COMINGS,
  DEED_CARDS,
  MARK,
  PLAYER_CARDS,
  PLAYER_HURT,
  RING,
  UPGRADED,
} from '../../packages/client/src/entities/player.ts';
import { END_CARDS } from '../../packages/client/src/entities/ending.ts';
import { SCREEN_CARDS, type ScreenCard } from '../../packages/client/src/entities/screen.ts';
import { SWARM, WORKS } from '../../packages/client/src/entities/works.ts';
import type { Clip } from '../../packages/client/src/render/clips.ts';

/** One thing that the game shows. */
export interface Look {
  who: string;
  what: string;
  /** Names of its clips. Null if it needs none, and empty if nobody has drawn it. */
  clips: string[] | null;
}

const EVENTS = 'Sucesos';
/** The interface is not drawn with clips: `css` or the frames of the page are enough. */
const SCREEN = 'Interfaz';

const ofClip = ({ clip, resting, front, back }: Clip): string[] =>
  [clip, resting, front, back].filter((name) => name !== undefined);
/** What is optional in a card: without it, it is still to be drawn. */
const ofName = (clip: string | null | undefined): string[] | null =>
  clip === null ? null : clip === undefined ? [] : [clip];

/** One that depends on how much, for example, is asked with nothing and with a lot. */
const ofAct = (act: Act): string[] | null => {
  const clips = typeof act.clip === 'function' ? [act.clip(0), act.clip(99)] : ofName(act.clip);
  return act.ring ? [...(clips ?? []), act.ring] : clips;
};

/** Everything that the cards give a look to: each state, each thing that goes over them and each event. */
export function looks(): Look[] {
  const all: Look[] = [];
  const add = (who: string, what: string, clips: string[] | null): void => void all.push({ who, what, clips });
  const each = (who: string, clips: Readonly<Record<string, Clip>>): void => {
    for (const [state, clip] of Object.entries(clips)) add(who, state, ofClip(clip));
  };

  /** On the body, and what goes with it at the place, which may be drawn for whatever they use. */
  const deed = (what: string, card: DeedCard, whose = 'Jugador'): void => {
    add('Jugador', what, card.gesture && ofClip(card.gesture));
    if (card.show !== null || card.clip) add(whose, whose === 'Jugador' ? `${what}.effect` : 'use', ofAct(card));
  };

  each('Jugador', PLAYER_CARDS[0].clips);
  add('Jugador', 'mark', [MARK, RING]);
  add('Jugador', 'hurt', ofName(PLAYER_HURT.clip));
  for (const [name, card] of Object.entries(DEED_CARDS)) deed(name, card);
  for (const [name, act] of Object.entries(COMINGS)) add('Jugador', name, ofAct(act));
  for (const kind of Object.values(EnemyKind)) {
    const { clips, birth, struck, hurt, burning, death, returns } = ENEMY_CARDS[kind],
      { name } = ENEMIES[kind];
    each(name, clips);
    add(name, 'birth', ofName(birth.clip));
    add(name, 'struck', ofAct(struck));
    add(name, 'hurt', ofName(hurt.clip));
    add(name, 'burning', ofName(burning.clip));
    add(name, 'death', ofAct(death));
    if (returns) add(name, 'returns', ofAct(returns));
  }
  // Two enemies share that of the blow on the ground, and each has its own card.
  add(ENEMIES[EnemyKind.NestQueen].name, 'lands', ofAct(queenSlam));
  add(ENEMIES[EnemyKind.EmberColossus].name, 'lands', ofAct(emberSlam));
  add(ENEMIES[EnemyKind.WhiteHunger].name, 'lands', ofAct(hungerSlam));
  for (const crop of Object.values(Crop)) {
    const { clips, waking, endings, pickup, given, use } = CROP_CARDS[crop],
      { name } = CROPS[crop];
    each(name, clips);
    for (const what of ['rises', 'bursts', 'gathers'] as const) add(name, what, ofClip(waking[what]));
    add(name, 'face', [waking.face, waking.ring]);
    for (const how of ['harvested', 'eaten', 'awaken'] as const) add(name, how, ofName(endings[how]));
    add(name, 'lie', ofClip(pickup.lie));
    add(name, 'last', ofClip(pickup.last));
    for (const what of ['drop', 'joins', 'expiring', 'lost'] as const) add(name, what, ofAct(pickup[what]));
    add(name, 'given', given.beast === undefined ? [] : ofClip(BEAST_GESTURES[given.beast]));
    deed(`Use.${name}`, use, name);
  }
  for (const [name, shot] of Object.entries(Shot)) {
    add('Disparos', name, ofClip(SHOT_CARDS[shot].clip));
    const { spent, through, stands, tail } = SHOT_CARDS[shot];
    add('Disparos', `${name}.spent`, ofAct(spent));
    if (stands) {
      add('Disparos', `${name}.sticks`, ofAct(stands.sticks));
      add('Disparos', `${name}.bitten`, ofAct(stands.bitten));
    }
    if (through) add('Disparos', `${name}.through`, ofAct(through));
    if (tail) add('Disparos', `${name}.tail`, tail.clips.flatMap(ofClip));
  }
  for (const [name, { icon }] of Object.entries(UPGRADE_CARDS))
    add('Mejoras', UPGRADES[Number(name) as OfferedId].name, [icon]);
  add('Mejoras', 'upgraded', ofAct(UPGRADED));
  add('Mejoras', 'sap', ['sap.drop']);
  add('Mejoras', 'cradle', [CRADLE.woven, CRADLE.still, CRADLE.holds, CRADLE.opens]);
  each('Corazón', heart.clips);
  each('Bestia', BEAST_CLIPS);
  each('Bestia', BEAST_GESTURES);
  add('Bestia', 'step', ofAct(STEP));
  add('Bestia', 'dust', ofClip(DUST));
  add('Bestia', 'flowers', [CROWN, ...FLOWERS.flat()].flatMap(ofClip));
  add('Bestia', 'vigor', ofClip(VIGOR));
  for (const [name, act] of Object.entries(beast)) add('Bestia', `${name}.effect`, ofAct(act));
  add('Paso', 'land', [PASS_CLIPS.crag, PASS_CLIPS.gate, PASS_CLIPS.lit, ...ofClip(PASS_CLIPS.eyes)]);
  add('Paso', 'assault', ofAct(CLIMB));
  for (const [name, act] of Object.entries(pass)) add('Paso', name, ofAct(act));
  add('Planta inquieta', 'scene', Object.values(WAKING));
  add('Planta inquieta', 'saved', ofAct(SAVED));
  add('Planta inquieta', 'justInTime', ofAct(JUST_IN_TIME));
  add('Caparazón', 'bed', [BED.breaks, BED.hem]);
  for (const [id, { icon, gained }] of Object.entries(BOON_CARDS))
    add('Caparazón', BOONS[Number(id) as BoonId].name, [icon, ...(ofAct(gained) ?? [])]);
  for (const [name, { stages }] of Object.entries(WORKS))
    add(
      'Caparazón',
      name,
      stages.flatMap(({ rises, stands }) => [rises, stands].flatMap(ofClip)),
    );
  add('Caparazón', 'swarm', [...SWARM.clips, SWARM.dazzled].flatMap(ofClip));
  add('Caparazón', 'rich', ofClip(RICH));
  for (const [name, { motion }] of Object.entries<ScreenCard>({ ...SCREEN_CARDS, ...END_CARDS }))
    add(SCREEN, name, motion === null ? null : motion === undefined ? [] : [`${SCREEN}.${name}`]);
  // The blows an enemy takes are in its card, and the end of a plant in that of its crop. Any player gives the same one.
  for (const [name, type] of Object.entries(Ev)) {
    if (type === Ev.Kill || type === Ev.Hit || type === Ev.Feed || ENDINGS[type]) continue;
    add(EVENTS, name, ofAct(cardOf({ type, x: 0, y: 0, a: 0, target: 0 })));
  }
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
