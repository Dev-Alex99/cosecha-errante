import { describe, expect, it } from 'vitest';
import { describeMissing, looks } from './arte/missing.ts';

describe('the table of what is missing', () => {
  it('sorts each thing by what it has, and leaves out what needs nothing', () => {
    const look = (what: string, clips: string[] | null, who = 'Avispa') => ({ who, what, clips });
    const all = [
      look('fly', ['wasp.fly']),
      look('sting', []),
      look('die', ['bug.die', 'wasp.fly']),
      look('Night', null),
      look('Boom', [], 'Sucesos'),
    ];
    const table = describeMissing(new Set(['bug']), ['wasp.fly', 'bug.die', 'bug.jump'], all);
    expect(table.split('\n').map((line) => line.split(/\s{2,}/))).toEqual([
      ['', 'SIN ANIMACIÓN', 'PROVISIONAL', 'HECHO'],
      ['Avispa', 'sting', 'die', 'fly'],
      ['Sucesos', 'Boom', '-', '-'],
      ['clips que ninguna ficha usa: bug.jump'],
      ['sin animación: 1 de 3 estados y 1 de 1 sucesos · provisionales: 1'],
    ]);
  });

  it('has a row for each state and each event of the game', () => {
    const all = looks();
    const of = (who: string): string[] => all.filter((l) => l.who === who).map((l) => l.what);
    expect(of('Langosta')).toEqual(['walk', 'warn', 'strike', 'eat', 'birth', 'struck', 'hurt', 'burning', 'death']);
    expect(of('Maíz')).toEqual([
      'dry',
      'sprout',
      'tall',
      'ripe',
      'restless',
      'rises',
      'bursts',
      'gathers',
      'face',
      'harvested',
      'eaten',
      'awaken',
      'lie',
      'last',
      'drop',
      'joins',
      'expiring',
      'lost',
      'given',
      'refused',
      'use',
    ]);
    expect(of('Sucesos')).toContain('Boom');
    // Everything is drawn, and nothing is provisional: whatever is missing from now on is a mistake.
    expect(all.length).toBeGreaterThan(150);
    expect(all.filter(({ clips }) => clips?.length === 0)).toEqual([]);
    // What ends a plant is of its crop, and the gesture of using it, of whoever uses it.
    expect(of('Sucesos')).not.toContain('Harvest');
    expect(of('Jugador')).toContain('Use.Maíz');
    expect(of('Sucesos')).not.toContain('Kill');
    // What needs no drawing, because something else shows it.
    expect(all.filter(({ clips }) => clips === null).map(({ who, what }) => `${who} ${what}`)).toEqual([
      'Jugador Dash',
      'Jugador Sing',
      'Jugador Sing.effect',
      'Reina del nido birth',
      'El Rescoldo birth',
      'El Hambre Blanca birth',
      'Reina de la última noche birth',
      'Maíz expiring',
      'Chile expiring',
      'Calabaza expiring',
      'Cebolla expiring',
      'Disparos Bomb.spent',
      'Disparos Swell.spent',
      'Disparos Frost.spent',
      'Disparos Rush.spent',
      'Disparos Onion.spent',
      'Disparos Tears.spent',
      'Disparos Sob.spent',
      'Disparos WickBomb.spent',
      'Disparos Wick.spent',
      'Bestia step',
      'Bestia go.effect',
      'Bestia pain.effect',
      'Bestia pleased.effect',
      'Bestia sigh.effect',
      'Bestia fears.effect',
      'Bestia sings.effect',
      'Paso near',
      'Paso arrive',
      'Paso lastNight',
      'Paso opens',
      'Paso liesDown',
      'Paso forest',
      'Paso darkens',
      'Paso sunned',
      'Interfaz close',
      'Interfaz bloom',
      'Interfaz falls',
      'Interfaz online',
      'Sucesos Night',
      'Sucesos Dawn',
      'Sucesos Assault',
      'Sucesos Give',
      'Sucesos Relic',
      'Sucesos Built',
      'Sucesos Dull',
      'Sucesos Toss',
      'Sucesos Haul',
    ]);
    expect(new Set(all.map(({ who, what }) => `${who} ${what}`)).size).toBe(all.length);
  });
});
