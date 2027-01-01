import { CUES } from '../../packages/client/src/entrance/script.ts';
import { SCRIPTS } from '../../packages/client/src/epilogue/script.ts';
import type { Cue } from '../../packages/client/src/sound/audio.ts';
import { SOUND_NAMES, type SoundName } from '../../packages/client/src/sound/sounds.ts';
import { BEAST_SOUNDS, JOURNEY_SOUNDS, NEW_LAND, STEP, beast } from '../../packages/client/src/entities/beast.ts';
import { soundOf, type Act } from '../../packages/client/src/entities/card.ts';
import { emberSlam } from '../../packages/client/src/entities/enemies/ember-colossus.ts';
import { LEAPS } from '../../packages/client/src/entities/ember.ts';
import { freezes, lanternLit, lanternOut, thaws } from '../../packages/client/src/entities/ice.ts';
import { queenSlam } from '../../packages/client/src/entities/enemies/nest-queen.ts';
import { hungerSlam } from '../../packages/client/src/entities/enemies/white-hunger.ts';
import { cardOf } from '../../packages/client/src/entities/events.ts';
import { BOON_CARDS } from '../../packages/client/src/entities/gifts.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../../packages/client/src/entities/index.ts';
import '../../packages/client/test/all-cards.ts';
import { BED_OPENS } from '../../packages/client/src/entities/land.ts';
import { pass } from '../../packages/client/src/entities/passing.ts';
import { COMINGS, DEED_CARDS, PLAYER_CARDS, UPGRADED } from '../../packages/client/src/entities/player.ts';
import { BUILDING_CARDS } from '../../packages/client/src/entities/buildings.ts';
import { INN } from '../../packages/client/src/entities/inn.ts';
import { inWood } from '../../packages/client/src/entities/raising.ts';
import { BLOW } from '../../packages/client/src/entities/neighbours.ts';
import { CRADLE } from '../../packages/client/src/entities/upgrades/patience.ts';
import { BRAMBLE } from '../../packages/client/src/entities/bramble.ts';
import { BEAT_SOUNDS, JUST_IN_TIME, SAVED } from '../../packages/client/src/entities/waking.ts';
import { END_CARDS } from '../../packages/client/src/entities/ending.ts';
import { BELL } from '../../packages/client/src/render/herd.ts';
import { HONOUR_SOUNDS } from '../../packages/client/src/render/honours.ts';
import { RIND_BREAKS } from '../../packages/client/src/render/meals.ts';
import { shrugs } from '../../packages/client/src/render/weeping.ts';
import { LESSON_CARDS } from '../../packages/client/src/entities/lesson.ts';
import { SCREEN_CARDS } from '../../packages/client/src/entities/screen.ts';
import {
  BOONS,
  BUILDINGS,
  Building,
  CROPS,
  ENEMIES,
  EnemyKind,
  Ev,
  SOB,
  Shot,
  type BoonId,
  type BuildingId,
  type CropKind,
} from '../../packages/shared/src/index.ts';

/** Something that happens in the game, and the sound its card asks for. */
export interface Row {
  who: string;
  what: string;
  cue: Cue;
}

/** Everything the cards know that happens. What an enemy, a plant or a shot brings of new appears here by itself. */
export function rows(): Row[] {
  const all: Row[] = [];
  const add = (who: string, cues: Readonly<Record<string, Cue>>): void => {
    for (const [what, cue] of Object.entries(cues)) all.push({ who, what, cue });
  };
  const acts = (who: string, some: Readonly<Record<string, Act>>): void => {
    for (const [what, act] of Object.entries(some)) add(who, { [what]: soundOf(act, 0) });
  };
  for (const [kind, { name }] of Object.entries(ENEMIES)) {
    const card = ENEMY_CARDS[Number(kind) as EnemyKind];
    add(name, {
      ...card.sounds,
      birth: card.birth.sound,
      struck: soundOf(card.struck, 0),
      burning: card.burning.sound,
      death: soundOf(card.death, 0),
      ...(card.treads && { treads: card.treads[0].sound }),
      ...(card.peels && { peels: soundOf(card.peels[1], 0), husk: soundOf(card.peels[0], 0) }),
      ...(card.words?.roars && { roars: soundOf(card.words.roars, 0) }),
    });
  }
  CROPS.forEach(({ name }, crop) => {
    const card = CROP_CARDS[crop as CropKind];
    const { drop, joins, expiring, lost } = card.pickup;
    add(name, card.sounds);
    acts(name, {
      given: card.given,
      ...(card.refused && { refused: card.refused }),
      use: card.use,
      drop,
      joins,
      expiring,
      lost,
    });
  });
  for (const [name, kind] of Object.entries(Shot)) {
    const { sound, spent, through, lands } = SHOT_CARDS[kind];
    add('Disparo', { [name]: sound });
    acts('Disparo', {
      [`${name}.spent`]: spent,
      ...(through && { [`${name}.through`]: through }),
      ...(lands && { [`${name}.lands`]: lands }),
    });
  }
  add('Jugador', PLAYER_CARDS[0].sounds);
  acts('Jugador', { ...DEED_CARDS, ...COMINGS, upgraded: UPGRADED });
  // The blows and the death of each enemy, the plant that wakes up and what the beast eats are already in their cards.
  for (const [name, type] of Object.entries(Ev))
    if (type !== Ev.Kill && type !== Ev.Hit && type !== Ev.Awaken && type !== Ev.Feed)
      add('Suceso', { [name]: soundOf(cardOf({ type, x: 0, y: 0, a: 0, target: 0 }), 0) });
  // Four enemies share that of the blow on the ground, and each has its own card.
  acts(ENEMIES[EnemyKind.NestQueen].name, { lands: queenSlam });
  acts(ENEMIES[EnemyKind.EmberColossus].name, { lands: emberSlam });
  acts(ENEMIES[EnemyKind.WhiteHunger].name, { lands: hungerSlam, freezes, thaws, lanternOut, lanternLit });
  acts(ENEMIES[EnemyKind.Onion].name, {
    cries: cardOf({ type: Ev.Slam, x: 0, y: 0, a: SOB.slam, target: 0 }),
    shrugs,
  });
  add('Planta inquieta', BEAT_SOUNDS);
  acts('Fuego lento', { leaps: LEAPS });
  acts('Planta inquieta', { saved: SAVED, justInTime: JUST_IN_TIME });
  add('Bestia', BEAST_SOUNDS);
  acts('Bestia', { step: STEP, ...beast });
  acts('Caparazón', { bed: BED_OPENS });
  for (const [id, { gained }] of Object.entries(BOON_CARDS))
    acts('Caparazón', { [BOONS[Number(id) as BoonId].name]: gained });
  acts('Paso', pass);
  add('Pueblo', { hammer: BLOW.sound });
  for (const [id, { raised }] of Object.entries({ ...BUILDING_CARDS, [Building.Inn]: INN.raised }))
    if (raised) add('Pueblo', { [BUILDINGS[Number(id) as BuildingId].name]: inWood.sound });
  add('Cabrero', { follows: BELL });
  add('Golosa', { rindBreaks: RIND_BREAKS });
  add('Sombrero', HONOUR_SOUNDS);
  add('Mejoras', { cradle: CRADLE.sound, bramble: BRAMBLE.sound });
  for (const [scene, cues] of [
    ['Entrada', CUES],
    ['Al ganar', SCRIPTS.won.cues],
    ['Al perder', SCRIPTS.lost.cues],
  ] as const)
    add(scene, Object.fromEntries(cues.map(([at, sound]) => [`segundo ${at.toFixed(1)}`, sound])));
  add('Travesía', { ...JOURNEY_SOUNDS, newLand: NEW_LAND.sound });
  for (const [name, { sound }] of Object.entries({ ...SCREEN_CARDS, ...END_CARDS })) add('Interfaz', { [name]: sound });
  for (const [name, { sound }] of Object.entries(LESSON_CARDS)) add('Guía', { [name]: sound });
  return all;
}

export interface Table {
  rows: Row[];
  /** Those that should sound and do not. */
  mute: Row[];
  /** Sounds that are made and that nothing asks for. */
  unused: SoundName[];
}

export function table(made: ReadonlySet<string>): Table {
  const all = rows();
  const asked = new Set<string>(all.map(({ cue }) => cue));
  return {
    rows: all,
    mute: all.filter(({ cue }) => cue === 'missing' || (cue !== 'silent' && !made.has(cue))),
    unused: SOUND_NAMES.filter((name) => made.has(name) && !asked.has(name)),
  };
}
