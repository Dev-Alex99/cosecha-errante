import type { Cue } from '../../packages/client/src/sound/audio.ts';
import { SOUND_NAMES, type SoundName } from '../../packages/client/src/sound/sounds.ts';
import { BEAST_SOUNDS, JOURNEY_SOUNDS } from '../../packages/client/src/entities/beast.ts';
import { soundOf } from '../../packages/client/src/entities/card.ts';
import { cardOf } from '../../packages/client/src/entities/events.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../../packages/client/src/entities/index.ts';
import { PLAYER_ACTS, PLAYER_CARDS } from '../../packages/client/src/entities/player.ts';
import { CROPS, ENEMIES, Ev, Shot, type CropKind, type EnemyKind } from '../../packages/shared/src/index.ts';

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
  for (const [kind, { name }] of Object.entries(ENEMIES)) {
    const card = ENEMY_CARDS[Number(kind) as EnemyKind];
    add(name, { ...card.sounds, death: soundOf(card.death, 0) });
  }
  CROPS.forEach(({ name }, crop) => {
    const card = CROP_CARDS[crop as CropKind];
    add(name, { ...card.sounds, use: soundOf(card.use, 0) });
  });
  for (const [name, kind] of Object.entries(Shot)) add('Disparo', { [name]: SHOT_CARDS[kind].sound });
  add('Jugador', PLAYER_CARDS[0].sounds);
  for (const [name, act] of Object.entries(PLAYER_ACTS)) add('Jugador', { [name]: soundOf(act, 0) });
  // The death of each enemy and the plant that wakes up are already in their cards.
  for (const [name, type] of Object.entries(Ev))
    if (type !== Ev.Kill && type !== Ev.Awaken)
      add('Suceso', { [name]: soundOf(cardOf({ type, x: 0, y: 0, a: 0, target: 0 }), 0) });
  add('Bestia', BEAST_SOUNDS);
  add('Travesía', JOURNEY_SOUNDS);
  add('Interfaz', { accept: 'accept', cancel: 'cancel', choose: 'choose' });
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
