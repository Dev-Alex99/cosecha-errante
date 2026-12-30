// Prototype of the interface (#149). Small patterns, a letter for each stitch: the colours are in cloth.ts.

export const HEART = `
.rr.rr.
rwrrrrr
rrrrrrr
.rrrrr.
..rrr..
...r...`;
export const HEART_LEFT = `
.rr....
rwrr...
rrrr...
.rrr...
..rr...
...r...`;
export const HEART_EMPTY = `
.xx.xx.
x..x..x
x.....x
.x...x.
..x.x..
...x...`;
export const COB = `
...y...
..yYy..
g.yyy.g
gg.a.gg
.ggagg.
..ggg..`;
export const COB_EMPTY = `
...x...
..x.x..
x.x.x.x
x..x..x
.x...x.
..xxx..`;
export const LEAF = `
....ll.
..lllg.
.lllgl.
.llgll.
.lgll..
G......`;
export const LEAF_EMPTY = `
....xx.
..x..x.
.x...x.
.x..x..
.x.x...
x......`;
export const CORN = `
...yy.
..yYya
.yyyya
lyyya.
llyag.
.lgg..`;
export const CHILI = `
.....g
...gg.
..rrr.
.rorR.
rrrR..
RR....`;
export const PUMPKIN = `
...g..
.oOgo.
oOoooa
oooooa
ooaoaa
.aaaa.`;
export const CROPS = [CORN, CHILI, PUMPKIN];
export const EMPTY = `
......
......
..xx..
..xx..
......
......`;
export const FLOWER = `
..p.p..
.pPpPp.
..pyp..
.pPpPp.
..pgp..
...g...`;
export const MOON = `
..WW..
.WW...
WWW...
WWW...
WWWW.W
.WWWW.`;
export const SUN = `
...a...
.a.y.a.
..yyy..
ayyYyya
..yyy..
.a.y.a.
...a...`;
export const CHEVRON = `
r..r..
.r..r.
..r..r
.r..r.
r..r..`;
/** Two mountains and the way between them. */
export const PASS = `
......w.......
.....www......
.....wbbw..w..
....wbbbb.www.
...bbbBBbwbbw.
..bbbBBBBbbBbb
.bbbBB..BBBBBb
bbbBB.yy.BBBBB
bbBB..yy..BBBB`;
export const TICK = `
.v..v..v.
..vvvvv..
.vyvvvyv.
..vvvvv..
.v.v.v.v.`;
export const TREE = `
...ppp...
..pPppP..
.ppppPpp.
.pPppppp.
..pppPp..
....n....
....n....
...nnn...`;
export const CONE = `
...oy.o..
....o....
...rOr...
..mrOrm..
..mmrmm..
.mmmrmmm.
.mmmmrmm.
mmmmmmmmm`;
export const FIR = `
....w....
...wtw...
...ttt...
..wtttw..
..ttttt..
.wtttttw.
.ttttttt.
....N....`;
export const LANDS = [TREE, CONE, FIR];

/** A plant that climbs, on both sides of the big cloth. */
export const CLIMBER = `
.....G.....
.....G.....
..ll.G.....
.llllG.....
..llgG.....
.....G.....
.....G.pp..
.....GpPPp.
.....GpPyp.
.....G.pp..
.....G.....
.....G.....
.....G.ll..
.....Gllll.
.....Ggll..
.....G.....
..rr.G.....
.rorrG.....
.rrrgG.....
..rR.G.....
...R.G.....
.....G.....
.....G.....
.....G.yy..
.....GyYyy.
.....GgyYy.
.....Glgyy.
.....G.ll..`;
export const TOPPING = `
r.....r.....
rr...rr..y..
rrr.rrr.yyy.
rr...rr..y..
r.....r.....`;
export const WAVE = `
..rr......
.r..r.....
r....r..rr
......rr..`;
export const NEEDLE = `
.....sS
....sSk
...sS..
..sS...
.sS....
sS.....
S......`;

/** From the side, as whoever embroiders it sees it: 46 by 27. `step` 0 or 1. */
export function beast(step: number): string {
  const W = 50,
    H = 30;
  const g: string[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => '.'));
  const put = (x: number, y: number, c: string): void => {
    const [i, j] = [Math.round(x), Math.round(y)];
    if (i >= 0 && j >= 0 && i < W && j < H) g[j][i] = c;
  };
  const oval = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    c: (x: number, y: number) => string,
    top = false,
  ): void => {
    for (let y = -ry; y <= (top ? 0 : ry); y++)
      for (let x = -rx; x <= rx; x++) if ((x / rx) ** 2 + (y / ry) ** 2 <= 1) put(cx + x, cy + y, c(x, y));
  };
  // Legs, two forward and two back.
  for (const [x, far] of [
    [12, 1],
    [31, 1],
    [9, 0],
    [28, 0],
  ] as const) {
    const s = (step ^ far ? 1 : -1) * 2;
    for (let y = 0; y < 7; y++)
      for (let w = 0; w < 5; w++)
        put(x + w + (y / 6) * s, 21 + y - (step ^ far && y > 5 ? 1 : 0), far ? 'e' : y > 5 ? 'e' : w === 4 ? 't' : 'T');
  }
  // Tail, neck and head.
  for (let i = 0; i < 6; i++) for (let w = 0; w < 3 - i / 3; w++) put(4 - i, 19 + w + i * 0.7, 't');
  oval(41, 19, 6, 4, (_, y) => (y < -1 ? 'h' : y > 2 ? 't' : 'T'));
  oval(46, 20, 3, 2, (_, y) => (y < 0 ? 'h' : 'T'));
  put(42, 17, 'y');
  put(43, 17, 'k');
  for (let x = 43; x < 49; x++) put(x, 21, 'e');
  // The shell, with its plates, and the garden on it.
  oval(
    20,
    21,
    18,
    12,
    (x, y) => (y > -2 ? 'n' : (Math.floor((x + 40) / 5) + Math.floor((y + 20) / 4)) % 2 ? 'a' : 'A'),
    true,
  );
  for (let x = 2; x < 39; x++) put(x, 21, 'N');
  for (let x = -14; x <= 14; x++) {
    const y = 21 - Math.sqrt(1 - (x / 18) ** 2) * 12;
    put(20 + x, y, 'g');
    put(20 + x, y + 1, x % 3 ? 'g' : 'G');
  }
  for (const [x, c, d] of [
    [-10, 'y', 'g'],
    [-4, 'r', 'g'],
    [3, 'o', 'l'],
    [9, 'p', 'g'],
  ] as const) {
    const y = 20 - Math.sqrt(1 - (x / 18) ** 2) * 12;
    put(20 + x, y, d);
    put(20 + x, y - 1, d);
    put(20 + x - 1, y - 2, c);
    put(20 + x + 1, y - 2, c);
    put(20 + x, y - 2, c);
    put(20 + x, y - 3, c);
  }
  return g.map((r) => r.join('')).join('\n');
}
/** The beast of the way, 13 by 9. */
export const TURTLE = `
...gygrg.....
..nanananTT..
.ananananTyT.
.nanananaTTTT
NNNNNNNNN....
.TT...TT.....
.ee...ee.....`;
