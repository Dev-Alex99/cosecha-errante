import { Deed } from '@ce/shared';
import { INK, RAMPS } from '../art/palette.ts';
import { Growth } from '../growth/brush.ts';

// What is drawn on the buttons: things, and never somebody. A farmer with their line of colour would be one more on the
// screen.

const { chili, hide, leaf, linen, heart, locust, root, skin, straw } = RAMPS;

/** Each letter, in all of them. What a picture needs of its own goes after it. */
const COLORS = { k: INK, w: linen[4] } as const;
const stampOf = (rows: string, colors: Readonly<Record<string, string>>): Growth => {
  const lines = rows.trim().split(/\s+/);
  return new Growth(lines[0].length, lines.length).stamp(rows, 0, 0, { ...COLORS, ...colors });
};

/** With the wind that it leaves behind. */
export const boot = (): Growth =>
  stampOf(
    `
    ..........kkkkkkk...
    .........kabbbbcck..
    .........kaabbbbck..
    .www......kkkkkkk...
    ..........kaabbck...
    .wwwww....kaabbck...
    ..........kaabbck...
    ...www....kaabbbk...
    ..........kaaabbkkk.
    .wwwwww..kaaabbbbcck
    .........kaaaabbbbbk
    ..wwww...kkkkkkkkkkk
    .........krrkrrrrrrk
    ..........kk.kkkkkk.
    `,
    { a: root[1], b: root[2], c: root[3], r: root[0] },
  );

/** With a stone in it. */
export const sling = (): Growth =>
  stampOf(
    `
    .kkk............kkk.
    kbcck..........kbcck
    kabck..........kabck
    kabckk........kkabck
    .kabwwk.kkkk.kwwabk.
    .kabckwkdeedkwkabck.
    .kabck.kdeddk.kabck.
    ..kabck.kddk.kabck..
    ..kabck..kk..kabck..
    ...kabck....kabck...
    ...kaabckkkkabbck...
    ....kaabbccabbck....
    .....kaaabbbbkk.....
    ......kkabbckk......
    .......kabbck.......
    .......kabbck.......
    .......kabbck.......
    .......kabbck.......
    .......kaabbk.......
    .......kkkkkk.......
    `,
    { a: root[1], b: root[2], c: root[3], d: linen[1], e: linen[3] },
  );

const seed = (): Growth =>
  stampOf(
    `
    ...........kkk..
    ...kkk....kllgk.
    ..kllgk..kllggk.
    ..kggglkklgggk..
    ...kkggkkggkk...
    .....kkgggk.....
    .......kgk......
    ......kkgkkk....
    ....kkbbbaaakk..
    ...kbccbbbaaaak.
    ..kbcwcbbbbaaaak
    ..kbccbbbbbaaaak
    ..kabbbbbbaaaadk
    ...kaabbaaaaddk.
    ....kkaaadddkk..
    ......kkkkkk....
    `,
    { a: straw[1], b: straw[2], c: straw[3], d: straw[0], g: leaf[2], l: leaf[3] },
  );

const can = (): Growth =>
  stampOf(
    `
    .......kkkkkk.......
    ......kk....kk......
    .....kk......kk.....
    kkk.kkkkkkkkkkkkk...
    kcbkkaabbbbbcccckkk.
    .kbakkaabbbbbcck..kk
    .kkbakkabbbbbcck...k
    ...kbakaabbbbcck..kk
    ..i.kaaaabbbbbckkkk.
    .i...kkaaabbbbck....
    ..i.i..kaaabbbbk....
    .i.i...kaaabbbbk....
    i..i...kkkkkkkkk....
    `,
    { a: locust[1], b: locust[2], c: locust[3], i: linen[4] },
  );

/** A fist around the stalks, and what has come out of the ground under it. */
const handful = (): Growth =>
  stampOf(
    `
    ..kk...kkk...kk..
    .kllk.kllgk.kllk.
    .kgllkkggkkkllgk.
    ..kgglkkgkkllgk..
    ...kkgglkgllkk...
    .....kkgggkk.....
    ...kkkkkkkkkkkk..
    ..kcckccbkcbkbbk.
    .kcbbkcbbkbbkbak.
    .kcbbkbbbkbbkbak.
    .kbbakbbakbakaak.
    ..kkkkkkkkkkkkk..
    ....kzzyyyxk.....
    .....kzyyxk......
    .....kyyyxk......
    ......kyxk.......
    .......kk........
    `,
    { a: skin[1], b: skin[2], c: skin[3], g: leaf[2], l: leaf[3], x: chili[1], y: chili[2], z: chili[3] },
  );

/** That of the beast, open. */
const mouth = (): Growth =>
  stampOf(
    `
    .....kkkkkkkk.......
    ...kkdccccbbbkk.....
    ..kdccceekcbbbbkkk..
    .kcccceekkcbbbbbbbk.
    .kcccbckkcbbbbbbkbk.
    kcccbbbbbbbbbbbbbbk.
    kccbbbbkkkkkkkkkkk..
    kcbbbkkwkwkwkwkwk...
    kcbbkrrrrrrrrrrk....
    kbbbkrrhhhhhrk......
    kbbakrhhhhhhhrkk....
    .kbbakkwkwkwkwkwkk..
    .kbbaaakkkkkkkkkabk.
    ..kbbaaaaaaaaaabbk..
    ...kkbbbbbbbbbkkk...
    .....kkkkkkkkk......
    `,
    { a: hide[1], b: hide[2], c: hide[3], d: hide[4], e: straw[4], r: heart[0], h: heart[2] },
  );

const sack = (): Growth =>
  stampOf(
    `
    ....kk...kk.....
    ...kcbkkkbck....
    ....kcbbbck.....
    .....ksssk......
    ....kcbbbak.....
    ...kccbbbbak....
    ..kccbbbbbbak...
    .kccbbbbbbbaak..
    .kcbbblbllbbak..
    .kcbbbllllbbak..
    .kcbbbbllbbbak..
    .kbbbbblbbbaak..
    .kabbbbbbbaaak..
    ..kkkkkkkkkkk...
    `,
    { a: linen[1], b: linen[2], c: linen[3], s: root[1], l: leaf[2] },
  );

/** What each thing that somebody can do there looks like. */
export const CHORES = {
  [Deed.Plant]: seed,
  [Deed.Water]: can,
  [Deed.Harvest]: handful,
  [Deed.Feed]: mouth,
  [Deed.Give]: sack,
} as const;
