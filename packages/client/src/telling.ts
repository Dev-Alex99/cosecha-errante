import {
  BIOMES,
  BUILDINGS,
  Boss,
  Crop,
  Leg,
  asked,
  mentionsOf,
  worksOf,
  worstOf,
  type BuildingId,
  type Culprit,
  type DeedName,
  type RunState,
  type Snapshot,
  type Tale,
} from '@ce/shared';

// What is said at the end of a journey: short, and each thing once. Alone, to one; with more, to all of them.

export interface Telling {
  tale: Tale;
  won: boolean;
  /** Only one played. */
  solo: boolean;
  /** Where it ended. */
  at: Pick<Snapshot, 'day' | 'night' | 'leg'>;
  run: Pick<RunState, 'lands' | 'stretch' | 'village'>;
}

const CULPRITS: Readonly<Record<Culprit, string>> = {
  hunger: 'el hambre',
  alone: 'levantarse sin ayuda',
  parasites: 'los parásitos',
  plants: 'las plantas despiertas',
  [Boss.NestQueen]: 'la Reina',
  [Boss.EmberColossus]: 'el Rescoldo',
  [Boss.WhiteHunger]: 'el Hambre Blanca',
  [Boss.LastQueen]: 'la Reina, al volver',
};
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const whenOf = ({ day, night }: { day: number; night: boolean }): string => `${night ? 'la noche' : 'el día'} ${day}`;

/** What happened, and what was hardest. Without anything to say of that, only the first. */
export function storyOf({ tale, won, solo, at, run }: Telling): string[] {
  const worst = worstOf(tale);
  const by = worst && (worst.by === 'alone' && solo ? 'levantarte sin ayuda' : CULPRITS[worst.by]);
  if (won)
    return [
      `${solo ? 'Cruzaste' : 'Cruzaron'} las tres tierras con la bestia en pie.`,
      worst ? `Lo más duro: ${by}, ${whenOf(worst)}.` : 'Nada llegó a su corazón.',
    ];
  const where =
    at.leg === Leg.Return
      ? 'a un paso del amanecer'
      : `${BIOMES[run.lands[run.stretch]].name}, etapa ${run.stretch + 1} de ${run.lands.length}`;
  return [
    `Cayó ${whenOf(at)}: ${where}.`,
    ...(worst ? [`Lo que más vida le quitó: ${by}, sobre todo ${whenOf(worst)}.`] : []),
  ];
}

export const waitsFor = (solo: boolean): string => `todavía ${solo ? 'te' : 'los'} espera`;

/** Of one of the lands. Empty if there is nothing to tell. */
export function harvestOf({ days }: Pick<Tale, 'days'>, stretch: number): string[] {
  let pulled = 0,
    awakened = 0;
  for (const day of days) {
    if (day.stretch !== stretch) continue;
    pulled += day.harvested + day.saved;
    awakened += day.awakened;
  }
  if (pulled + awakened === 0) return [];
  return [
    count(pulled, 'cosecha', 'cosechas'),
    awakened === 0 ? 'ninguna despertó' : count(awakened, 'despertó', 'despertaron'),
  ];
}

/** The decision of the game, what was shot and what the beast ate; what that did, and how many enemies it took. */
export function choicesOf(tale: Tale): { decided: string; did: string; killed: string } {
  let shot = 0,
    fed = 0,
    killed = 0;
  for (const day of tale.days) {
    shot += day.shot;
    fed += day.fed;
    killed += day.killed;
  }
  const did = [tale.ran > 0 && `corrió ${tale.ran} s`, tale.healed > 0 && `recobró ${tale.healed} de vida`]
    .filter(Boolean)
    .join(' y ');
  return {
    decided: `${count(shot, 'disparado', 'disparados')}, ${fed} para la bestia`,
    did: did && `Con eso ${did}`,
    killed: count(killed, 'enemigo menos', 'enemigos menos'),
  };
}

/** One, two and three: in a sentence. */
const listOf = (all: readonly string[]): string => all.join(', ').replace(/, (?!.*, )/, ' y ');

/** What outlives the journey, also when it is lost, and what is left for the next thing. */
export function staysOf({ run: { village, stretch }, at, solo }: Telling): string[] {
  const open = (Object.keys(BUILDINGS).map(Number) as BuildingId[])
    .map((id) => ({ id, ...BUILDINGS[id], ...worksOf(village, id) }))
    .filter(({ levels }) => levels.length > 0);
  const built = open.filter(({ level }) => level > 0).map(({ name, level }) => `${name} ${level}`),
    next = open.find(({ level, levels }) => level < levels.length);
  const stays = built.length > 0 ? `${listOf(built)}, para siempre` : `${next?.name} en ruinas`;
  if (!next) return [stays];
  const { id, name, level, relic, given } = next;
  const isNew = stretch === 0 && at.leg !== Leg.Village && !relic && given.every((units) => units === 0);
  if (built.length === 0 && isNew) return [waitsFor(solo)];
  const left = Object.values(Crop).reduce<number>((sum, crop) => {
    const { needs, has } = asked(village, id, crop);
    return sum + Math.max(0, needs - has);
  }, 0);
  const what =
    left > 0
      ? `${left === 1 ? 'falta' : 'faltan'} ${count(left, 'cosecha', 'cosechas')}`
      : 'falta la reliquia de un jefe';
  // What was already said is not named again.
  if (built.length > 0 && level === 0) return [stays, `${name}: ${what}`];
  return [stays, `F${what.slice(1)} para ${level > 0 ? `el ${level + 1}` : 'levantarlo'}`];
}

const DEEDS: Readonly<Record<DeedName, (n: number) => string>> = {
  raised: (n) => `levantó a los demás ${count(n, 'vez', 'veces')}`,
  saved: (n) => `salvó ${count(n, 'planta', 'plantas')} a tiempo`,
  fed: (n) => `dio de comer a la bestia ${count(n, 'vez', 'veces')}`,
  given: (n) => `entregó ${count(n, 'cosecha', 'cosechas')} al pueblo`,
  shot: (n) => `disparó ${count(n, 'cultivo', 'cultivos')}`,
  watered: (n) => `regó ${count(n, 'planta', 'plantas')}`,
  harvested: (n) => `cosechó ${count(n, 'planta', 'plantas')}`,
  planted: (n) => `plantó ${count(n, 'semilla', 'semillas')}`,
};
/** Something good of each one, and true also of whoever did nothing that can be counted. Nobody if there is only one. */
export const praiseOf = (tale: Tale): Map<number, string> =>
  new Map(
    mentionsOf(tale).map(({ id, deed, times }) => [
      id,
      deed ? DEEDS[deed](times) : 'acompañó a la bestia hasta el final',
    ]),
  );
