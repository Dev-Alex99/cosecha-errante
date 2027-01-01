import { describe, expect, it } from 'vitest';
import {
  CUES,
  CUTS,
  MOMENTS,
  STILLS,
  WORDS,
  betweenStills,
  shotAt,
  stillAt,
  through,
  wordsAt,
} from '../src/entrance/script.ts';
import { OF_THE_ENTRANCE, OF_THE_HILL } from '../src/sound/entrance.ts';

/** Everything that it sounds like, also what it has in common with the end of a journey. */
const MADE = { ...OF_THE_HILL, ...OF_THE_ENTRANCE };

describe('el guion de la escena de entrada', () => {
  it('cada plano empieza en su segundo y acaba donde empieza el siguiente', () => {
    const cuts = Object.entries(CUTS);
    for (const [i, [name, from]] of cuts.slice(0, -1).entries()) {
      const to = cuts[i + 1][1];
      expect([shotAt(from), shotAt(to - 0.001)]).toEqual([name, name]);
      expect(through(shotAt(from), from)).toBe(0);
      expect(through(shotAt(from), (from + to) / 2)).toBeCloseTo(0.5);
    }
  });

  it('dura entre 32 y 34 segundos, y los latidos llegan hacia el tercero', () => {
    expect(CUTS.ends).toBeGreaterThanOrEqual(32);
    expect(CUTS.ends).toBeLessThanOrEqual(34);
    expect(MOMENTS.thuds[0]).toBeCloseTo(3, 0);
  });

  it('las frases no se pisan, y da tiempo a leer cada una', () => {
    let last = 0;
    for (const [from, to, text] of WORDS) {
      expect(from).toBeGreaterThanOrEqual(last);
      // As slow as whoever has just learnt to read subtitles: 20 letters in a second.
      expect(to - from).toBeGreaterThan(Math.max(1.2, text.length / 20));
      expect([wordsAt(from), wordsAt(to)]).toEqual([text, WORDS.find(([at]) => at === to)?.[2] ?? '']);
      last = to;
    }
    expect(last).toBeLessThan(CUTS.ends);
  });

  it('«Llegan.» se lee después de la llamada, que viene tras un segundo de quietud', () => {
    const { stands, calls } = MOMENTS;
    expect(calls - stands).toBeGreaterThan(1);
    expect(WORDS.find(([, , text]) => text === 'Llegan.')![0]).toBeGreaterThan(calls + 1);
  });

  it('lo que suena va en orden, y todo lo suyo suena alguna vez', () => {
    const times = CUES.map(([at]) => at);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
    const heard = new Set<string>(CUES.map(([, sound]) => sound));
    expect(Object.keys(MADE).filter((name) => !heard.has(name))).toEqual([]);
  });

  it('cada golpe suena cuando da, y cada paso a otra tierra, justo antes', () => {
    const { thuds, opens, slams, settles, stands } = MOMENTS;
    const heardAt = (name: string): number[] => CUES.filter(([, sound]) => sound === name).map(([at]) => at);
    // Two that nobody understands yet, and one more just before it opens its eye.
    expect(heardAt('hillBeats')).toEqual([...thuds, opens - 0.7]);
    expect(heardAt('hillLands')).toEqual([slams, stands]);
    expect(heardAt('hillPasses')).toEqual([CUTS.fire, CUTS.ice].map((cut) => cut - 0.2));
    // The other two legs, and at least a step in each land.
    const treads = heardAt('hillTreads');
    expect(treads[0]).toBe(settles);
    for (const land of ['forest', 'fire', 'ice']) expect(treads.map(shotAt)).toContain(land);
    expect(heardAt('dawn')).toEqual([CUTS.dawn - 0.2]);
    // Whatever is of the hill has its recipe here, also in the still version.
    const asked = [...CUES, ...STILLS].map((one) => one.at(-1) as string | null);
    expect(asked.filter((name) => name?.startsWith('hill') && !(name in MADE))).toEqual([]);
  });

  it('los golpes y su voz callan lo demás; los pájaros, los pasos y los cortes, no', () => {
    const hushes = Object.entries(MADE).flatMap(([name, { ducks }]) => (ducks === 'hard' ? [name] : []));
    expect(hushes).toEqual(['hillBeats', 'hillLands', 'hillRises', 'hillStrains', 'hillBreaks', 'hillCalls']);
  });

  it('cuenta la historia con estas palabras', () => {
    expect(WORDS.map(([, , text]) => text)).toEqual([
      'Las colinas no nacen.',
      'Llegan.',
      'La tuya se enfría. Esta aún anda.',
      'Acompáñala a través de tres tierras.',
      'Come lo que plantas en su lomo.',
      'Lo que espera de más se levanta.',
      'Si llega al amanecer, ya tendrás casa.',
    ]);
  });

  it('quieta, enseña cada sitio y cada momento, menos los que son solo movimiento', () => {
    const { ends, beats, leg, ...rest } = CUTS;
    expect(STILLS.map(([at]) => shotAt(at))).toEqual(Object.keys(rest));
    expect([ends, beats, leg].every((at) => STILLS.every(([still]) => still !== at))).toBe(true);
  });

  it('quieta cuenta lo mismo: cada frase se lee en alguna de sus imágenes, en el mismo orden', () => {
    const read = STILLS.map(([at]) => wordsAt(at)).filter(Boolean);
    expect([...new Set(read)]).toEqual(WORDS.map(([, , text]) => text));
  });

  it('cada imagen quieta dura lo suyo, y después no queda ninguna', () => {
    let from = 0;
    for (const [i, [, seconds]] of STILLS.entries()) {
      expect([stillAt(from), stillAt(from + seconds - 0.001)]).toEqual([i, i]);
      from += seconds;
    }
    expect(stillAt(from)).toBe(STILLS.length);
    // One goes out before the next one comes, and in the middle each of them is seen whole.
    const [, first] = STILLS[0];
    expect([0, first - 0.001, first, first / 2].map((at) => Math.round(betweenStills(at)))).toEqual([1, 1, 1, 0]);
  });
});
