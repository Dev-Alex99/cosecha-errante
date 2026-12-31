import { beforeEach, describe, expect, it } from 'vitest';
import type { Sound, SoundName } from '../src/sound/sounds.ts';
import { MAX_VOICES, Voices, type Ask, type Voice } from '../src/sound/voices.ts';

const SOUND: Sound = {
  pack: 'start',
  takes: [[2, 1]],
  group: 'effects',
  gain: 0,
  priority: 4,
  voices: 99,
  pitch: 0,
  gap: 0,
  distance: { full: 60, half: 130 },
  ducks: null,
};
const WARNING: Sound = { ...SOUND, group: 'warnings', ducks: 'soft' };

let voices: Voices;
beforeEach(() => {
  voices = new Voices();
});
const ask = (sound: Partial<Sound>, now = 0, how: Ask = {}, name: SoundName = 'hit') =>
  voices.ask(name, { ...SOUND, ...sound }, now, how);
/** It must be heard. */
function heard(sound: Partial<Sound>, now = 0, how: Ask = {}, name: SoundName = 'hit'): Voice {
  const answer = ask(sound, now, how, name);
  expect(answer?.refused).toBeNull();
  return answer!.voice!;
}
const dbOf = ({ gain }: Voice): number => 20 * Math.log10(gain);

describe('las tomas', () => {
  it.each([2, 3, 5])('de %i, nunca la misma dos veces seguidas, y salen todas', (length) => {
    const takes = Array.from({ length }, (_, i) => [i * 2, 1] as const);
    const heardFrom = Array.from({ length: 500 }, (_, i) => heard({ takes }, i * 2).from);
    for (let i = 1; i < heardFrom.length; i++) expect(heardFrom[i]).not.toBe(heardFrom[i - 1]);
    for (const [from] of takes) expect(heardFrom.filter((f) => f === from).length).toBeGreaterThan(300 / length);
  });

  it('con una sola, suena esa', () => {
    expect([0, 2, 4].map((now) => heard({}, now).from)).toEqual([2, 2, 2]);
  });

  it('la misma partida suena siempre igual', () => {
    const play = (): Voice[] => Array.from({ length: 20 }, (_, i) => heard({ pitch: 2, priority: 1 }, i * 2));
    const first = play();
    voices = new Voices();
    expect(play()).toEqual(first);
  });
});

describe('cuántas a la vez', () => {
  it('si no caben cae la menos importante, y entre iguales la más antigua', () => {
    const all = Array.from({ length: MAX_VOICES }, (_, i) => heard({ priority: i === 5 || i === 9 ? 2 : 3 }));
    expect(ask({ priority: 2 })).toEqual({ voice: null, refused: 'voices', cut: [] });
    expect(ask({ priority: 3 })).toMatchObject({ refused: null, cut: [all[5].id] });
    expect(ask({ priority: 3 })).toMatchObject({ refused: null, cut: [all[9].id] });
    expect(ask({ priority: 3 })).toMatchObject({ refused: 'voices' });
    // Once they end there is room again.
    expect(ask({ priority: 1 }, 1.01)).toMatchObject({ refused: null, cut: [] });
  });

  it('cada sonido tiene además las suyas, sin echar a otro', () => {
    heard({ voices: 2 });
    heard({ voices: 2 });
    expect(ask({ voices: 2 })?.refused).toBe('voices');
    heard({ voices: 2 }, 0, {}, 'boom');
  });

  it('no se repite antes de tiempo', () => {
    heard({ gap: 100 });
    expect(ask({ gap: 100 }, 0.09)).toEqual({ voice: null, refused: 'gap', cut: [] });
    heard({ gap: 100 }, 0.09, {}, 'boom');
    heard({ gap: 100 }, 0.11);
  });

  it('un sonido más agudo acaba antes, y deja su sitio', () => {
    const { rate } = heard({ voices: 1, pitch: 12 });
    expect(rate).not.toBe(1);
    expect(ask({ voices: 1 }, 1 / rate - 0.01)?.refused).toBe('voices');
    heard({ voices: 1 }, 1 / rate + 0.01);
  });
});

describe('cómo suena', () => {
  it('entero hasta su distancia, la mitad a la siguiente, y a su lado', () => {
    expect(heard({}, 0, { dx: 60 })).toMatchObject({ gain: 1, pan: 60 / 320 });
    expect(heard({}, 0, { dy: -190 })).toMatchObject({ gain: 0.5, pan: 0 });
    expect(heard({}, 0, { dx: -900 }).pan).toBe(-0.8);
    expect(heard({ distance: null }, 0, { dx: 900 })).toMatchObject({ gain: 1, pan: 0 });
  });

  it('varía de tono y de volumen dentro de lo que dice, y lo importante siempre igual de fuerte', () => {
    const many = Array.from({ length: 300 }, (_, i) => heard({ pitch: 2, priority: 3, gain: -6 }, i * 2));
    const tones = many.map(({ rate }) => 12 * Math.log2(rate)),
      levels = many.map(dbOf);
    expect(Math.min(...tones)).toBeGreaterThanOrEqual(-2);
    expect(Math.max(...tones)).toBeLessThanOrEqual(2);
    expect(Math.max(...tones) - Math.min(...tones)).toBeGreaterThan(3.5);
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(-7.5);
    expect(Math.max(...levels)).toBeLessThanOrEqual(-5);
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(2);
    expect(dbOf(heard({ priority: 4, gain: -6 }, 999))).toBeCloseTo(-6);
  });

  it('lo que pasa lejos no baja la música', () => {
    expect(heard({ ducks: 'hard' }, 0, { dx: 250 }).ducks).toBe('hard');
    expect(heard({ ducks: 'hard' }, 0, { dx: 270 }).ducks).toBeNull();
  });
});

describe('los avisos', () => {
  const near = { dx: 90, maker: 7 };

  it('contra ti suena más fuerte y baja el resto; contra otro, ni una cosa ni la otra', () => {
    const mine = heard({ ...WARNING, distance: null }, 0, { ...near, aimed: true }),
      other = heard({ ...WARNING, distance: null }, 0, { ...near, maker: 8 });
    expect(mine).toMatchObject({ aimed: true, ducks: 'soft' });
    expect(other).toMatchObject({ aimed: false, ducks: null });
    expect([dbOf(mine), dbOf(other)].map(Math.round)).toEqual([4, -6]);
    // What an enemy does that is no warning is heard whole.
    expect(dbOf(heard({ distance: null }, 0, near, 'tickBite'))).toBeCloseTo(0);
    // Against the heart, it is for everybody.
    const all = heard({ ...WARNING, distance: null }, 0, { ...near, maker: 9, shared: true });
    expect(all).toMatchObject({ aimed: false, ducks: 'soft' });
    expect(dbOf(all)).toBeCloseTo(0);
    // As the one that no enemy makes.
    expect(dbOf(heard({ ...WARNING, distance: null }))).toBeCloseTo(0);
  });

  it('contra ti siempre tiene sitio: ni espera ni cede ante nada que no sea otro igual', () => {
    const warn = (now: number, how: Ask): ReturnType<typeof ask> =>
      ask({ ...WARNING, gap: 500, voices: 1, priority: 1 }, now, how);
    const other = warn(0, { maker: 1 })!.voice!;
    expect(warn(0.1, { maker: 2, aimed: true })).toMatchObject({ refused: null, cut: [other.id] });
    expect(warn(0.6, { maker: 3 })?.refused).toBe('voices');
    for (let i = 0; i < MAX_VOICES + 5; i++) expect(ask({ priority: 5 })?.cut ?? []).toEqual([]);
  });

  it('no empieza otra vez mientras dura, y se corta si quien lo hace ya no está', () => {
    const { id } = heard(WARNING, 0, near);
    expect(ask(WARNING, 0.5, near)).toBeNull();
    heard(WARNING, 0.5, { ...near, maker: 8 });
    // The same enemy can be heard biting while its warning ends.
    voices.leave(8, 0.5);
    const bite = heard({}, 0.5, near, 'tickBite');
    expect(voices.leave(7, 0.6)).toEqual([id, bite.id]);
    expect(voices.leave(7, 0.6)).toEqual([]);
    heard(WARNING, 0.7, near);
    expect(voices.leave(7, 5)).toEqual([]);
  });

  it('el que llega tarde empieza más adelante, para acabar cuando cae el golpe', () => {
    expect(heard(WARNING, 0, { late: 0.4 })).toMatchObject({ from: 2.4, seconds: 0.6 });
    expect(ask(WARNING, 3, { late: 1 })?.refused).toBe('late');
  });
});

it('quien pide una nota más alta la oye más alta, y dura menos', () => {
  const [low, high] = [heard({}), heard({}, 2, { up: 12 })];
  expect(low.rate).toBe(1);
  expect(high.rate).toBeCloseTo(2);
});
