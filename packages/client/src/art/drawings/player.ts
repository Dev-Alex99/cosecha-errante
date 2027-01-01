import type { EntityDrawing } from '../drawing.ts';
import { BRACED, GRIEVING, SIZE, X, Y, blank, farmer, film, gesture, lying, seen, type Posture } from '../farmer.ts';
import { PLUG, TICK, balloon, can, cob, greens, leaves, pepper, seed, sling } from '../farmer-things.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, burst, star, wave } from '../parts.ts';

const { team: TEAM, linen: LINEN } = RAMPS;

export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  clips: {
    ...seen(
      'rest',
      () => [{ scarf: 0 }, { scarf: 0.25, squash: 1 }, { scarf: 0.5, squash: 1, eyes: 'shut' }, { scarf: 0.75 }],
      { ticks: [14, 12, 3, 9], loop: true },
    ),
    ...seen(
      'walk',
      (view) =>
        Array.from({ length: 6 }, (_, i) => {
          const s = wave(i / 6),
            c = wave(i / 6 + 0.25);
          const bob = Math.abs(c) * 1.6;
          return {
            bob,
            scarf: i / 6,
            wind: 1.1,
            shade: 1 - bob * 0.06,
            hat: [0, bob < 0.5 ? 1 : 0],
            ...(view === 'side'
              ? {
                  lean: 1.5,
                  feet: `${-4.4 * s},${Math.max(0, c) * 3} ${4.4 * s},${Math.max(0, -c) * 3}`,
                  hands: `${5 * s},${-8 - bob} ${1 - 5.5 * s},${-8 - bob}`,
                }
              : {
                  feet: `-3,${Math.max(0, s) * 3} 3,${Math.max(0, -s) * 3}`,
                  hands: `-6.5,${-7.5 - s * 2.2 - bob} 6.5,${-7.5 + s * 2.2 - bob}`,
                }),
          } satisfies Posture;
        }),
      { ticks: 3, loop: true },
    ),
    ...seen(
      'dash',
      (view) => {
        const side = view === 'side';
        const low = side ? '-9,-9 -6,-7' : '-10,-10 10,-10';
        return [
          { squash: 4, wind: 0.8, hands: low, scarf: 0.1, lean: side ? 2 : 0 },
          {
            squash: 2,
            bob: 3,
            wind: 2,
            hands: low,
            scarf: 0.3,
            lean: side ? 7 : 0,
            hat: [side ? -1 : 0, -1],
            shade: 0.8,
            ...(side && { feet: '-11,4 -5,2' as const }),
          },
          {
            squash: 2,
            bob: 2,
            wind: 2.1,
            hands: low,
            scarf: 0.55,
            lean: side ? 7 : 0,
            hat: [side ? -2 : 0, -1],
            shade: 0.85,
            ...(side && { feet: '-10,3 4,1' as const }),
          },
          { squash: 4, wind: 1.3, scarf: 0.8, lean: side ? 3 : 0, feet: BRACED },
        ];
      },
      { ticks: [1, 2, 2, 1.5] },
    ),

    /** The stone leaves in the first frame, and the rest gets the next one ready. */
    ...gesture(
      'fire',
      [1.5, 2, 2, 2.5],
      [
        { hands: '-8,-13 11,-12 | -9,-12 3,-4 | -10,-9 11,-21', lean: -1.5, wind: 1.3, held: sling },
        { hands: '-6,-10 10,-10 | -7,-9 3,-5 | -8,-8 10,-18', squash: 1, wind: 1, held: sling },
        { hands: '4,-8 7,-8 | -1,-7 4,-6 | -6,-9 8,-13', squash: 1, wind: 0.7, held: sling },
        { hands: '1,-11 10,-11 | -3,-10 3,-5 | -7,-11 10,-18', wind: 0.5, held: sling },
      ],
    ),
    ...gesture(
      'corn',
      [2, 3, 3, 2],
      [
        {
          hands: '5,-8 9,-9 | -2,-5 3,-4 | -10,-14 10,-19',
          lean: -4,
          squash: 1,
          wind: 1.6,
          hat: [1, -2],
          held: cob,
        },
        {
          hands: '3,-8 7,-8 | -2,-6 3,-5 | -9,-12 10,-17',
          lean: -3,
          squash: 2,
          wind: 1.2,
          hat: [0, -1],
          held: cob,
        },
        { hands: '4,-7 8,-8 | -2,-6 3,-5 | -8,-10 9,-15', lean: -1, squash: 1, wind: 0.8, held: cob },
        { hands: '-3,-7 5,-6 | -5,-7 5,-6 | -7,-8 7,-9', wind: 0.5 },
      ],
    ),
    /** Bites it and breathes out. */
    ...gesture(
      'chili',
      [3, 3, 3, 2],
      [
        {
          hands: '-7,-9 7,-12 | -8,-9 4,-11 | -9,-9 10,-13',
          lean: 5,
          squash: 1,
          wind: 1.6,
          eyes: 'shut',
          held: pepper,
        },
        {
          hands: '-8,-10 7,-11 | -9,-10 4,-10 | -10,-10 10,-12',
          lean: 6,
          squash: 2,
          wind: 1.8,
          eyes: 'shut',
          hat: [-1, -1],
          held: pepper,
        },
        { hands: '-6,-8 6,-9 | -7,-8 5,-8 | -8,-8 9,-10', lean: 3, squash: 2, wind: 1.1, held: pepper },
        { hands: '-4,-7 5,-13 | -6,-7 3,-12 | -7,-7 7,-9', lean: 1, squash: 1, wind: 0.6, eyes: 'shut' },
      ],
    ),
    /** With both hands from over the head. It leaves in the first frame. */
    ...gesture(
      'pumpkin',
      [2, 2.5, 2.5, 2],
      [
        {
          hands: '9,-19 12,-16 | -7,-4 7,-4 | -10,-21 10,-21',
          lean: 4,
          squash: -1,
          wind: 1.5,
          hat: [-1, -1],
        },
        { hands: '9,-7 11,-5 | -5,-2 5,-2 | -9,-16 9,-16', lean: 6, squash: 3, wind: 1.6 },
        { hands: '3,-5 6,-4 | -6,-4 6,-4 | -8,-11 8,-11', lean: 3, squash: 2, wind: 1 },
        { hands: '-3,-7 3,-7 | -6,-6 6,-6 | -7,-8 7,-8', lean: 1, squash: 1, wind: 0.6 },
      ],
    ),
    ...gesture(
      'plant',
      [2, 2, 2, 2],
      [
        { hands: '2,-5 9,-5 | -6,-4 3,-3 | -8,-7 9,-12', lean: 4, squash: 3, held: seed },
        { hands: '3,-3 9,-1 | -5,-2 3,-1 | -8,-6 9,-10', lean: 5, squash: 5 },
        { hands: '7,-2 10,-2 | -2,-1 4,-1 | -9,-9 9,-9', lean: 5, squash: 4 },
        { hands: '-2,-6 5,-6 | -6,-6 5,-6 | -7,-8 7,-8', lean: 2, squash: 1 },
      ],
    ),
    ...gesture(
      'water',
      [2, 2.5, 2.5, 2],
      [
        { hands: '2,-9 7,-11 | -6,-7 2,-8 | -7,-8 10,-14', lean: 1, held: can(0.2) },
        { hands: '3,-9 8,-11 | -5,-8 2,-8 | -7,-9 11,-15', lean: 3, squash: 1, held: can(1, 2) },
        { hands: '3,-9 8,-10 | -5,-8 2,-7 | -7,-9 11,-14', lean: 3, squash: 1, held: can(1.2, 3) },
        { hands: '-1,-7 6,-8 | -6,-7 3,-6 | -7,-8 9,-10', held: can(0) },
      ],
    ),
    /** Pulls with both hands until it comes out. */
    ...gesture(
      'harvest',
      [1.5, 2, 2.5, 2],
      [
        { hands: '6,-3 9,-3 | -3,-2 3,-2 | -9,-11 9,-11', lean: 4, squash: 4 },
        { hands: '4,-5 7,-5 | -3,-4 3,-4 | -9,-13 9,-13', lean: -2, squash: 4, eyes: 'shut' },
        {
          hands: '3,-21 8,-22 | -8,-21 8,-22 | -10,-21 10,-22',
          lean: -2,
          squash: -2,
          wind: 1.2,
          hat: [0, -1],
          held: greens,
        },
        { hands: '-1,-9 5,-11 | -6,-9 6,-11 | -7,-9 8,-11', squash: 1, wind: 0.7 },
      ],
    ),
    /** Over the shoulder, towards the mouth. */
    ...gesture(
      'feed',
      [1.5, 2, 2, 2],
      [
        { hands: '-6,-7 9,-20 | -6,-7 8,-20 | -7,-8 10,-22', lean: 3, squash: -1, wind: 1.4 },
        { hands: '-7,-8 12,-12 | -7,-8 5,-4 | -8,-8 11,-17', lean: 5, squash: 1, wind: 1.5 },
        { hands: '-6,-7 8,-5 | -6,-7 3,-3 | -7,-8 9,-11', lean: 4, squash: 2, wind: 1 },
        { hands: '-4,-7 4,-7 | -6,-7 5,-6 | -7,-8 7,-8', lean: 1, squash: 1, wind: 0.6 },
      ],
    ),

    /** On one knee, pressing with both hands. */
    ...seen(
      'help',
      (view) =>
        [0, 1, 0.5, 0].map((push, i) => ({
          squash: 5 + push * 2,
          scarf: i / 4,
          lean: view === 'side' ? 4 + push : 0,
          feet: BRACED,
          hands: (
            {
              side: `7,${-4 + push * 2} 10,${-4 + push * 2}`,
              front: `-2,${-3 + push * 2} 3,${-3 + push * 2}`,
              back: `-9,${-7 + push} 9,${-7 + push}`,
            } as const
          )[view],
        })),
      { ticks: [4, 3, 3, 4], loop: true },
    ),
    /** Asleep on their feet: nobody is moving them. */
    away: film(
      [0, 1, 2, 3].map((i) => {
        const frame = farmer('front', { eyes: 'shut', squash: i % 3 ? 2 : 1, hat: [0, 2], scarf: i / 4, wind: 0.2 });
        const glow = blank();
        const [x, y] = [X + 11 + (i % 2), Y - 24 - i * 3];
        if (i > 0) glow.stamp(i > 1 ? 'xxxx ..x. .x.. xxxx' : 'xxx .x. xxx', { x: LINEN[4] }, x, y).contour(INK);
        return { ...frame, glow };
      }),
      { ticks: [12, 10, 10, 10], loop: true },
    ),
    cheer: film(
      (
        [
          { squash: 3, hands: '-8,-9 8,-9' },
          {
            bob: 6,
            squash: -1,
            hands: '-9,-30 9,-30',
            hat: [0, -2],
            shade: 0.7,
            feet: '-4,6 4,4',
            eyes: 'shut',
          },
          {
            bob: 9,
            squash: -1,
            hands: '-10,-34 10,-34',
            hat: [0, -3],
            shade: 0.6,
            feet: '-4,8 4,9',
            eyes: 'shut',
          },
          { bob: 4, hands: '-10,-25 10,-25', hat: [0, -1], shade: 0.8, feet: '-3,3 3,4' },
        ] satisfies Posture[]
      ).map((how: Posture, i) => farmer('front', { ...how, scarf: i / 4, wind: 0.8 })),
      { ticks: [3, 3, 4, 3], loop: true },
    ),
    /** With the hat in the hands. */
    grieve: film(
      [1, 2, 2, 1].map((squash, i) =>
        farmer('front', { squash, eyes: 'shut', scarf: i / 4, wind: 0.2, hat: 'hands', hands: GRIEVING }),
      ),
      { ticks: [14, 8, 14, 8], loop: true },
    ),

    /** Goes over whatever they are doing. */
    hurt: film(
      [0.1, 0.45, 0.8].map((t) => {
        const glow = burst(blank(), X, Y - 12, t, {
          angles: around(7, 0.03),
          reach: 17,
          rise: 3,
          fall: 5,
          size: 2.8,
          ramp: RAMPS.heart.slice(1),
        });
        if (t < 0.4) star(star(glow, X, Y - 12, 10, SIGNS.flash, 3), X, Y - 12, 6, SIGNS.spark, 1);
        return { glow };
      }),
      { ticks: [1.3, 1.3, 1.4], pack: 'day' },
    ),
    fall: film(
      [
        farmer('side', { lean: -4, feet: '-4,0 6,3', hands: '-9,-14 8,-15', eyes: 'hurt', hat: [2, -4], wind: 0.8 }),
        farmer('side', {
          lean: -6,
          squash: 6,
          feet: '3,1 8,4',
          hands: '-10,-8 6,-13',
          eyes: 'hurt',
          hat: [-1, -9],
          wind: 1,
        }),
        lying(0.6),
        lying(1, { waving: 0.4 }),
      ],
      { ticks: [2, 2, 1.5, 2], pack: 'day' },
    ),
    /** Their hand asks for help. */
    down: film(
      [lying(1), lying(1, { breath: 1, waving: 0.7 }), lying(1, { breath: 1, waving: 1 }), lying(1, { waving: 0.6 })],
      { ticks: [14, 4, 8, 5], loop: true },
    ),
    rise: film(
      [
        lying(0.8, { waving: 0.6 }),
        farmer('side', { lean: 3, squash: 8, feet: '-4,0 7,0', hands: '-8,-2 5,-4', eyes: 'shut' }),
        farmer('side', { lean: 4, squash: 4, feet: BRACED, hands: '-5,-5 6,-5' }),
        farmer('side', { squash: -1, hands: '-6,-12 4,-21', hat: [0, -1], wind: 0.9 }),
      ],
      { ticks: [2, 2.5, 2.5, 3], pack: 'day' },
    ),

    join: film(
      [0.1, 0.35, 0.6, 0.85].map((t) => leaves(t, RAMPS.leaf.slice(1))),
      { ticks: [2, 2, 3, 3] },
    ),
    leave: film(
      [0.1, 0.35, 0.6, 0.85].map((t) => leaves(t, RAMPS.linen)),
      { ticks: [2, 2, 3, 3] },
    ),
    lost: film(
      [0, 1, 2, 1, 2].map((up) => ({ glow: balloon(PLUG, up, RAMPS.heart[2]) })),
      { ticks: [3, 3, 14, 12, 10] },
    ),
    back: film(
      [0, 1, 2, 1].map((up) => ({ glow: balloon(TICK, up, RAMPS.leaf[1]) })),
      { ticks: [3, 3, 14, 8] },
    ),

    /** The shape of each player, in the order of the team: on their hat, where `mark` says, and on the ground. */
    mark: film(
      [
        '.xxx. xxxxx xxxxx xxxxx .xxx.',
        '..x.. ..x.. .xxx. .xxx. xxxxx',
        'xxxxx xxxxx xxxxx xxxxx xxxxx',
        '..x.. .xxx. xxxxx .xxx. ..x..',
      ].map((rows) => ({ body: blank().stamp(rows, { x: INK }, X, Y - 5) })),
      { ticks: 1 },
    ),
    ring: film(
      [
        blank().ball(X, Y, 10.6, 5, [INK]),
        blank().poly(
          [
            [X - 11, Y + 5],
            [X, Y - 7],
            [X + 11, Y + 5],
          ],
          INK,
        ),
        blank().rect(X - 10, Y - 4, 20, 9, INK),
        blank().poly(
          [
            [X - 12, Y],
            [X, Y - 6.5],
            [X + 12, Y],
            [X, Y + 6.5],
          ],
          INK,
        ),
      ].map((shape) => ({ ground: shape.contour(TEAM[3]).repaint((color) => (color === INK ? null : color)) })),
      { ticks: 1 },
    ),
  },
} satisfies EntityDrawing;
