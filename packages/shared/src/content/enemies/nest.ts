import type { NestDef } from '../defs.ts';

export const nest: NestDef<'shut' | 'open'> = {
  family: 'nest',
  name: 'Nido',
  states: { shut: {}, open: { untouchable: true } },
  /** One flame breaks it, once it has burnt, and so does one bomb. Stones and corn bounce off. */
  hp: 27,
  armour: 11,
  speed: 0,
  radius: 10,
  damage: 0,
  flies: false,
  rooted: true,
};
