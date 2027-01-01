import { Feat, GUESTS, Guest, type FeatId, type GuestId } from '@ce/shared';

/** What each one gives and what it takes, as on the cards of the workshop. */
export const TOLD: Readonly<Record<GuestId, { name: string; gives: string; takes: string }>> = {
  [Guest.Usual]: { name: 'Como siempre', gives: '', takes: 'Sin nada a favor ni en contra.' },
  [Guest.Singer]: {
    name: GUESTS[Guest.Singer].name,
    gives: 'Si paras un segundo, cantas: cerca, nada crece ni despierta.',
    takes: 'Cantando no haces nada más.',
  },
  [Guest.Muleteer]: {
    name: GUESTS[Guest.Muleteer].name,
    gives: 'Das de comer a la bestia desde lejos.',
    takes: 'Lo que das alimenta un cuarto menos.',
  },
  [Guest.Goatherd]: {
    name: GUESTS[Guest.Goatherd].name,
    gives: 'Lo que despierta te sigue a ti, y no va al corazón.',
    takes: 'Te atacan a ti, y desde el doble de lejos.',
  },
  [Guest.Glutton]: {
    name: GUESTS[Guest.Glutton].name,
    gives:
      'Comes del almacén: el maíz te cura, el chile te hace correr, la calabaza te libra de un golpe y la cebolla riega.',
    takes: 'De día te curas tres veces más despacio.',
  },
};

/** The one of always has no feat behind. `HAT_ASKS`: what the group has to do for each of the others to bloom. */
export const PLAIN_HAT = 'El de siempre';
export const HAT_ASKS: Readonly<Record<FeatId, string>> = {
  [Feat.Queen]: 'el grupo tumbe a la Reina del nido',
  [Feat.Ember]: 'el grupo tumbe al Rescoldo',
  [Feat.Hunger]: 'el grupo tumbe al Hambre Blanca',
  [Feat.Journey]: 'el grupo llegue al final del viaje',
  [Feat.Asleep]: 'el grupo pase una etapa sin que despierte ninguna planta',
  [Feat.Standing]: 'el grupo pase una etapa sin que nadie caiga',
  [Feat.Late]: 'el grupo arranque 40 plantas inquietas en un viaje',
  [Feat.Whole]: 'el grupo acabe todas las obras del pueblo',
};

/** In the middle of a line. */
export const goesAs = (guest: GuestId): string =>
  `Vas como ${guest === Guest.Usual ? 'siempre' : GUESTS[guest].name.replace(/^./, (first) => first.toLowerCase())}`;
