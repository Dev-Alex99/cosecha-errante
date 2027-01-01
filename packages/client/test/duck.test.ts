import { expect, it } from 'vitest';
import { Duck } from '../src/sound/mixer.ts';

/** What is written down for the gain: from when, towards what. */
type Written = [at: number, gain: number][];

function listen(): { duck: Duck; written: () => Written } {
  let written: Written = [];
  const gain = {
    cancelScheduledValues: (at: number) => void (written = written.filter(([when]) => when < at)),
    setTargetAtTime: (value: number, at: number) => void written.push([at, Math.round(value * 1000) / 1000]),
  };
  const duck = new Duck({ createGain: () => ({ gain }) } as unknown as BaseAudioContext);
  return { duck, written: () => written };
}

it('baja hasta lo más hondo que se pida, y sube por pasos según acaba cada uno, lleguen en el orden que lleguen', () => {
  const { duck, written } = listen();
  duck.hold(1, 20, 0, 3);
  duck.hold(2, 40, 0, 1);
  duck.hold(3, 6, 0, 2);
  // The one of 6 dB is never the deepest: where it ends, nothing changes.
  expect(written()).toEqual([
    [0, 0.01],
    [1, 0.1],
    [3, 1],
  ]);
});

it('el que se calla antes de tiempo deja de contar, y los demás siguen', () => {
  const { duck, written } = listen();
  duck.hold(1, 20, 0, 3);
  duck.hold(2, 40, 0, 2);
  duck.release(2, 1);
  expect(written()).toEqual([
    [0, 0.01],
    [1, 0.1],
    [3, 1],
  ]);
  // Over by then, it has nothing to say.
  duck.release(1, 4);
  expect(written()).toHaveLength(3);
});
