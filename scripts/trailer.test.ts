import { describe, expect, it } from 'vitest';
import type { Voice } from '../packages/client/src/sound/voices.ts';
import { parseSteps } from './ver/options.ts';
import {
  BEAT,
  BEATS,
  LONG,
  NAMES,
  SCORE,
  inGoes,
  momentOf,
  secondsOf,
  shotNamed,
  shotOf,
  startOf,
} from './trailer/shots.ts';
import { TAIL, ordersOf, scoreOf, type Said } from './trailer/sound.ts';

const voice = (id: number, seconds = 0.2, group: Voice['group'] = 'effects'): Voice => ({
  id,
  group,
  pack: 'synth',
  from: 0,
  seconds,
  rate: 1,
  gain: 1,
  pan: 0,
  aimed: false,
  ducks: null,
});
const says = (at: number, one: Voice): Said[number] => ({ what: 'voice', name: 'harvest', voice: one, at });

describe('the shots', () => {
  it('follow each other on the beats of the music, which does not have to start again', () => {
    for (const name of NAMES) expect(startOf(name) % BEAT).toBe(0);
    expect(LONG).toBeLessThanOrEqual(48);
    for (const { at } of SCORE) expect(at % BEAT).toBe(0);
  });

  it.each(NAMES)('%s is played in whole frames', (name) => {
    const shot = shotOf(name);
    if (!('from' in shot)) return;
    const waits = parseSteps(shot.steps).flatMap((step) => ('ms' in step && step.ms !== null ? [step.ms] : []));
    for (const ms of [shot.from, ...waits]) expect(ms % 50).toBe(0);
  });

  it('of the end follow each other, and what goes on after it repeats a jump', () => {
    const ends = NAMES.flatMap((name) => {
      const shot = shotOf(name);
      return 'ends' in shot ? [{ from: shot.ends, to: shot.ends + secondsOf(shot) }] : [];
    });
    ends.slice(1).forEach(({ from }, i) => expect(from).toBeCloseTo(ends[i].to));
    for (let time = 0; time < ends.at(-1)!.to; time += 1 / 60) expect(momentOf(time)).toBeLessThan(6);
    expect(momentOf(5.6 + 13 / 30)).toBeCloseTo(5.6);
    expect(momentOf(3)).toBe(3);
  });

  it('are recorded in goes that do not keep the machine, without leaving any out', () => {
    const goes = inGoes(NAMES);
    expect(goes.flat()).toEqual(NAMES);
    for (const go of goes) expect(go.reduce((sum, name) => sum + secondsOf(shotOf(name)), 0)).toBeLessThanOrEqual(13);
    expect(inGoes(NAMES, true).length).toBeLessThan(goes.length);
    expect(() => shotNamed('nada')).toThrow('no hay ningún plano "nada"');
  });
});

describe('the sound of a shot', () => {
  const place = { start: 10, long: 3, index: 2 };

  it('is what starts while it is seen, without the interface', () => {
    const said = [says(-0.1, voice(1)), says(0, voice(2)), says(1, voice(3, 0.2, 'interface')), says(3, voice(4))];
    expect(ordersOf(said, place)).toEqual([{ what: 'voice', at: 10, voice: voice(20_002) }]);
  });

  it('does not go on for long after the cut, and stops when it did', () => {
    const said: Said = [says(2.5, voice(1, 2)), says(2.6, voice(2, 2)), { what: 'stop', id: 2, at: 2.8 }];
    expect(ordersOf(said, place).filter(({ what }) => what === 'stop')).toEqual([
      { what: 'stop', at: 13 + TAIL, id: 20_001 },
      { what: 'stop', at: 13 + TAIL, id: 20_002 },
      { what: 'stop', at: 12.8, id: 20_002 },
    ]);
  });

  it('goes in order with the rest and with the music, without taking the place of any other', () => {
    const orders = scoreOf(() => [{ what: 'voice', name: 'hillBeats', voice: voice(1), at: 0.5 }]);
    expect(orders.map(({ at }) => at)).toEqual(orders.map(({ at }) => at).toSorted((a, b) => a - b));
    const ids = orders.flatMap((one) => (one.what === 'voice' ? [one.voice.id] : []));
    expect(new Set(ids).size).toBe(NAMES.length + BEATS.length);
    expect(orders.filter(({ what }) => what === 'scene')).toHaveLength(SCORE.length);
    expect(() => scoreOf(() => [])).toThrow('no se oye el corazón');
  });
});
