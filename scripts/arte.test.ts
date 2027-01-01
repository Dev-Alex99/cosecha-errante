import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import createDecoder from '@jsquash/webp/codec/dec/webp_dec.js';
import { PNG } from 'pngjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BIOME_PACKS,
  PACKS,
  type ClipDrawing,
  type EntityDrawing,
  type PackName,
} from '../packages/client/src/art/drawing.ts';
import { COLORS, INK, RAMPS, SHADOW } from '../packages/client/src/art/palette.ts';
import { lengthen, type Written } from '../packages/client/src/art/sheet.ts';
import { share } from './arte/hands.ts';
import { build, checkColors, draw, encode, outdated, pack, save, outline } from './arte/pack.ts';
import { createPicture, readColor, readEntity, type DrawnClip, type Picture } from './arte/pictures.ts';
import { stripOf } from './arte/strip.ts';
import { showClip } from './ver/clip.ts';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, '.verify/arte-test');
beforeAll(() => {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
});
afterAll(() => rmSync(OUT, { recursive: true, force: true }));

const PALETTE = { r: '#ff0000', g: '#00ff00', s: '#0000ff80' };
const entity = (clip: ClipDrawing, more: Partial<EntityDrawing> = {}): EntityDrawing => ({
  pack: 'start',
  size: { width: 3, height: 2 },
  feet: { x: 1, y: 2 },
  palette: PALETTE,
  clips: { go: clip },
  ...more,
});
const read = (clip: ClipDrawing, more?: Partial<EntityDrawing>): DrawnClip =>
  readEntity('bug', entity(clip, more), OUT)[0];

/** A picture as text: the letter of each pixel, `#` for black and `?` for any other colour. */
function letters({ width, height, data }: Picture): string {
  const known = new Map([...Object.entries(PALETTE).map(([l, c]) => [c, l] as const), ['#000000', '#']]);
  const row = (y: number): string =>
    Array.from({ length: width }, (_, x) => {
      const [r, g, b, a] = data.subarray((y * width + x) * 4);
      if (a === 0) return '.';
      const hex = Buffer.from([r, g, b]).toString('hex');
      return known.get(`#${hex}`) ?? known.get(`#${hex}${a.toString(16)}`) ?? '?';
    }).join('');
  return Array.from({ length: height }, (_, y) => row(y)).join(' ');
}

describe('a drawing written as text', () => {
  it('has its frames side by side, and more below after an empty line', () => {
    const body = `
      r.. .g.
      rr. .gg

      ..s
      ...`;
    expect(read({ ticks: 1, body }).layers.body!.map(letters)).toEqual(['r.. rr.', '.g. .gg', '..s ...']);
  });

  it('can repeat a frame, and a layer of one frame lasts for the whole clip', () => {
    const A = 'r..\nr..',
      B = '..r\n..r';
    const clip = read({ ticks: [1, 2, 3], ground: 'sss\n...', body: [A, [B, A]] });
    expect(clip.layers.body!.map(letters)).toEqual(['r.. r..', '..r ..r', 'r.. r..']);
    expect(clip.layers.ground!.map(letters)).toEqual(Array(3).fill('sss ...'));
    expect(clip).toMatchObject({ name: 'bug.go', ticks: [1, 2, 3], loop: false, impact: null });
    expect(read({ ticks: 2, body: [A, B], impact: 0 })).toMatchObject({ ticks: [2, 2], impact: 0 });
    // It goes with its entity, unless it says otherwise.
    expect(clip.pack).toBe('start');
    expect(read({ ticks: 1, body: A, pack: 'day' }).pack).toBe('day');
  });

  it('can also be painted with the brush, in the size of its entity', () => {
    const painted = (width: number) => ({ width, height: 2, pixels: ['#ff0000', ...Array(width * 2 - 1).fill(null)] });
    const clip = read({ ticks: 1, body: [painted(3), 'g..\n...'] }, { palette: PALETTE });
    expect(clip.layers.body!.map(letters)).toEqual(['r.. ...', 'g.. ...']);
    expect(() => read({ ticks: 1, body: painted(4) })).toThrow('capa body: mide 4x2 y debe medir 3x2');
  });

  it('gets a contour around everything that stands up, and only there', () => {
    const size = { width: 5, height: 3 };
    const clip: ClipDrawing = {
      ticks: 1,
      ground: 'sssss\nsssss\nsssss',
      body: '.....\n.r...\n.....',
      glow: '.....\n..g..\n.....',
    };
    const { ground, body } = read(clip, { size, outline: '#000000' }).layers;
    expect(letters(body![0])).toBe('.##.. #r.#. .##..');
    expect(letters(ground![0])).toBe('sssss sssss sssss');
    expect(letters(read({ ...clip, outline: false }, { size, outline: '#000000' }).layers.body![0])).toBe(
      '..... .r... .....',
    );
  });

  it.each<[string, ClipDrawing, string, Partial<EntityDrawing>?]>([
    ['a short row', { ticks: 1, body: 'rrr\nrr' }, 'bug.go: capa body: fotograma 0, fila 1: mide 2 y debe medir 3: rr'],
    ['a missing row', { ticks: 1, body: 'rrr\nrrr\n\nrrr' }, 'fotograma 1: tiene 1 filas y debe tener 2'],
    ['a missing frame', { ticks: 1, body: 'rrr rrr\nrrr' }, 'hay 1 fotogramas, y en la primera, 2'],
    ['an unknown letter', { ticks: 1, glow: 'rrr\nrqr' }, 'capa glow: fotograma 0, fila 1: la letra "q"'],
    ['a bad colour', { ticks: 1, body: 'rrr\nrrr' }, '"red" no es un color', { palette: { r: 'red' } }],
    ['a contour that does not fit', { ticks: 1, body: '...\n.r.' }, 'toca el borde', { outline: '#000000' }],
    [
      'layers of different lengths',
      { ticks: 1, body: ['rrr\nrrr', 'rrr\nrrr', 'rrr\nrrr'], glow: 'r.. r..\n... ...' },
      'capa glow: tiene 2 fotogramas; deben ser 3',
    ],
    ['times of other frames', { ticks: [1, 1], body: 'rrr\nrrr' }, 'ticks dice 2 duraciones y hay 1'],
    ['a frame that lasts nothing', { ticks: 0, body: 'rrr\nrrr' }, 'más de 0 ticks'],
    ['a blow out of the clip', { ticks: 1, impact: 1, body: 'rrr\nrrr' }, 'impact es 1'],
    ['a blow in a loop', { ticks: 1, impact: 0, loop: true, body: 'rrr\nrrr' }, 'no puede repetirse'],
    ['a loop in another pack', { ticks: 1, loop: true, pack: 'day', body: 'rrr\nrrr' }, 'otra parte (day)'],
    ['a blow in another pack', { ticks: 1, impact: 0, pack: 'day', body: 'rrr\nrrr' }, 'otra parte (day)'],
    ['one that stays, in another pack', { ticks: 1, stays: true, pack: 'day', body: 'rrr\nrrr' }, 'otra parte (day)'],
    ['nothing at all', { ticks: 1 }, 'no tiene ningún dibujo'],
    ['a sheet that is not there', { ticks: 1, body: { png: 'no.png', frames: 1 } }, 'capa body: no.png: ENOENT'],
  ])('says where it is wrong: %s', (_, clip, message, more) => {
    expect(() => read(clip, more)).toThrow(message);
  });
});

describe('a PNG sheet', () => {
  function sheet(name: string, rows: string[]): void {
    const png = new PNG({ width: rows[0].length, height: rows.length });
    rows.forEach((row, y) =>
      Array.from(row).forEach((letter, x) => {
        // What cannot be seen has a colour too, and it must not count.
        const color = { r: [255, 0, 0, 255], g: [0, 255, 0, 255], '.': [9, 9, 9, 0] }[letter]!;
        png.data.set(color, (y * png.width + x) * 4);
      }),
    );
    writeFileSync(join(OUT, name), PNG.sync.write(png));
  }

  it('gives the same as the text, from left to right and from top to bottom', () => {
    sheet('walk.png', ['r...g.', 'rr..gg', '..g...', '......']);
    const text = 'r.. .g.\nrr. .gg\n\n..g\n...';
    const png = read({ ticks: 1, body: { png: 'walk.png', frames: 3 } });
    expect(png).toEqual(read({ ticks: 1, body: text }));
  });

  it('must divide in frames, and have as many as it says', () => {
    sheet('walk.png', ['r...g.', 'rr..gg']);
    expect(() => read({ ticks: 1, body: { png: 'walk.png', frames: 3 } })).toThrow('solo caben 2 fotogramas, no 3');
    sheet('odd.png', ['r...', 'rr..']);
    expect(() => read({ ticks: 1, body: { png: 'odd.png', frames: 1 } })).toThrow('mide 4x2');
  });
});

/** Everything that `pnpm arte` leaves. */
const FILES = [
  ...[...PACKS, ...BIOME_PACKS].flatMap((name) => [`${name}.webp`, `${name}.json`]),
  'outlines.json',
  'outlines-onion.json',
];
const jsonOf = <T>(files: ReadonlyMap<string, Uint8Array>, name: string): T =>
  JSON.parse(Buffer.from(files.get(name)!).toString()) as T;

describe('the atlas', () => {
  /** Every frame of a layer as it was drawn, from what the game downloads. */
  function unpack({ sheet, frames, clips }: ReturnType<typeof pack>, name: string, layer: 'body' | 'ground') {
    return clips[name].layers[layer]!.map((n) => {
      const out: Picture = { width: 3, height: 2, data: new Uint8Array(24) };
      if (n < 0) return letters(out);
      const [x, y, width, height, left, top] = frames[n];
      for (let v = 0; v < height; v++)
        for (let u = 0; u < width; u++) {
          const from = ((y + v) * sheet.width + x + u) * 4;
          out.data.set(sheet.data.subarray(from, from + 4), ((top + 2 + v) * 3 + left + 1 + u) * 4);
        }
      return letters(out);
    });
  }

  const body = 'r.. .g. ... r..\nrr. .gg ... rr.\n\n.r. ggg\n.rr ggg';
  const clips = [read({ ticks: 1, body, ground: 'sss\n...' })];

  it('gives back every frame where it was, and keeps the equal ones only once', () => {
    const atlas = pack(clips);
    expect(unpack(atlas, 'bug.go', 'body')).toEqual(clips[0].layers.body!.map(letters));
    expect(unpack(atlas, 'bug.go', 'ground')).toEqual(Array(6).fill('sss ...'));
    const { layers } = atlas.clips['bug.go'];
    expect(layers.body![2]).toBe(-1);
    expect(layers.body![3]).toBe(layers.body![0]);
    // The fifth is the first one moved: another frame, with the same pixels.
    const [first, , , , moved] = layers.body!.map((n) => atlas.frames[n]);
    expect(moved.slice(0, 4)).toEqual(first.slice(0, 4));
    expect(moved[4]).toBe(first[4] + 1);
  });

  it('leaves a gap between frames, and grows when they do not fit', () => {
    const size = { width: 90, height: 100 };
    const block = (letter: string): string => Array(100).fill(letter.repeat(90)).join('\n');
    const atlas = pack([read({ ticks: 1, body: ['r', 'g', 's'].map(block) }, { size })]);
    expect(atlas.sheet).toMatchObject({ width: 256, height: 201 });
    expect(atlas.frames.map(([x, y]) => [x, y])).toEqual([
      [0, 0],
      [91, 0],
      [0, 101],
    ]);
    const wide = { width: 2049, height: 1 };
    expect(() => pack([read({ ticks: 1, body: 'r'.repeat(2049) }, { size: wide })])).toThrow('no caben');
  });

  it('is written in short, and the game reads the same', async () => {
    const wide = read({ ticks: [2, 3], impact: 1, body: 'r..\nr..\n\nrrr\n.g.' });
    const { atlases, files } = await build([...clips, { ...wide, name: 'bug.stay' }]);
    const { frames, clips: packed } = atlases.get('start')!;
    expect(lengthen(jsonOf<Written>(files, 'start.json'))).toEqual({ frames, clips: packed });
  });

  it('is one for each pack, and of those that come later the first download knows their outline', async () => {
    const drawing = (pack: PackName, more: Partial<ClipDrawing> = {}): DrawnClip[] =>
      readEntity(
        `${pack}er`,
        entity({ ticks: 1, body: '... .rr\n.r. .r.', ...more }, { pack, feet: { x: 1, y: 1 } }),
        OUT,
      );
    const { atlases, files } = await build([
      ...drawing('start', { loop: true }),
      // Whoever attacks, whoever only goes on, and what happens once.
      ...drawing('day', { impact: 1, ground: 'sss\n...' }),
      ...drawing('night', { loop: true }),
      ...drawing('waking'),
      ...drawing('awakened'),
      ...drawing('pass'),
      ...drawing('boss', { stays: true }),
      ...drawing('village', { stays: true }),
      ...drawing('forest', { loop: true }),
    ]);
    expect([...atlases].map(([name, atlas]) => [name, Object.keys(atlas.clips)])).toEqual([
      ['start', ['starter.go']],
      ['day', ['dayer.go']],
      ['waking', ['wakinger.go']],
      ['awakened', ['awakeneder.go']],
      ['night', ['nighter.go']],
      ['onion', []],
      ['pass', ['passer.go']],
      ['boss', ['bosser.go']],
      ['turns', []],
      ['freed', []],
      ['ember', []],
      ['molten', []],
      ['hunger', []],
      ['blizzard', []],
      ['famine', []],
      ['return', []],
      ['feast', []],
      ['revenge', []],
      ['fury', []],
      ['farewell', []],
      ['village', ['villageer.go']],
      ['crafts', []],
      ['guests', []],
      ['entrance', []],
      ['vistas', []],
      ['forest', ['forester.go']],
      ['volcano', []],
      ['ice', []],
    ]);
    expect([...files.keys()].toSorted()).toEqual(FILES.toSorted());
    // As it is when it starts: one pixel, under and to the right of its feet.
    expect(jsonOf(files, 'outlines.json')).toEqual({
      dayer: {
        body: [0, 0, 1, 1],
        rows: [0, 1],
        ground: [-1, -1, 3, 1],
        color: '#ff0000',
        clips: [],
        blows: ['go'],
      },
      nighter: { body: [0, 0, 1, 1], rows: [0, 1], color: '#ff0000', clips: ['go'], blows: [] },
      // It ends, but nothing else is seen of whoever does it.
      bosser: { body: [0, 0, 1, 1], rows: [0, 1], color: '#ff0000', clips: ['go'], blows: [] },
    });
  });

  it('before it arrives, everyone is known by their colour: the most common one that can be seen at night', () => {
    const palette = { o: INK, d: '#804020', l: '#ffb000', w: '#ffffff' };
    const colorOf = (body: string): string => {
      const drawing = entity({ ticks: 1, loop: true, body }, { palette, size: { width: 5, height: 2 } });
      return outline(readEntity('bug', drawing, OUT)).bug.color;
    };
    expect(colorOf('olldd\nodoow')).toBe('#ffb000');
    expect(colorOf('ooddd\nodddl')).toBe('#804020');
    // Nothing but its outline.
    expect(colorOf('ooooo\n.....')).toBe(INK);
  });

  it('before it arrives, everyone has their silhouette, row by row and without holes', () => {
    const drawing = entity(
      { ticks: 1, loop: true, body: '.....\n.r.r.\n.....\n..rrr' },
      { size: { width: 5, height: 4 }, feet: { x: 0, y: 0 } },
    );
    const { body, rows } = outline(readEntity('bug', drawing, OUT)).bug;
    expect(body).toEqual([1, 1, 4, 3]);
    expect(rows).toEqual([0, 3, 0, 0, 1, 3]);
  });

  it('before it arrives, whoever is drawn in two halves has the silhouette of both', () => {
    const halves = { legs: '...\n.r.\nrrr', body: '.g.\n.g.\n...' };
    const drawing = entity(
      { ticks: 1, loop: true, ...halves },
      { size: { width: 3, height: 3 }, feet: { x: 0, y: 0 } },
    );
    const { body, rows } = outline(readEntity('bug', drawing, OUT)).bug;
    expect(body).toEqual([0, 0, 3, 3]);
    expect(rows).toEqual([1, 1, 1, 1, 0, 3]);
  });

  it('is WebP without loss, and the same bytes every time', async () => {
    const [one, two] = [await build(clips), await build(clips)];
    expect(one.files).toEqual(two.files);
    const wasmBinary = readFileSync(createRequire(import.meta.url).resolve('@jsquash/webp/codec/dec/webp_dec.wasm'));
    // The decoder is made for browsers.
    const ImageData = function (data: Uint8ClampedArray, width: number, height: number) {
      return { data, width, height };
    };
    Object.assign(globalThis, { ImageData });
    const decoder = await createDecoder({ noInitialRun: true, wasmBinary });
    const { width, height, data } = decoder.decode(one.files.get('start.webp') as Uint8Array<ArrayBuffer>)!;
    Reflect.deleteProperty(globalThis, 'ImageData');
    const { sheet } = one.atlases.get('start')!;
    expect({ width, height, data: [...data] }).toEqual({ ...sheet, data: [...sheet.data] });
  });

  it('is written only where it changed, and says what is out of date', async () => {
    const folder = join(OUT, 'packed');
    const { files } = await build(clips);
    expect(outdated(files, folder)).toEqual(FILES);
    expect(save(files, folder)).toEqual(FILES);
    expect(save(files, folder)).toEqual([]);
    // Another time moves no pixel, and another colour does.
    const slower = await build([{ ...clips[0], ticks: [2, 1, 1, 1, 1, 1] }]);
    expect(outdated(slower.files, folder)).toEqual(['start.json']);
    const other = await build([read({ ticks: 1, body }, { palette: { ...PALETTE, r: '#ee0000' } })]);
    expect(outdated(other.files, folder)).toEqual(['start.webp', 'start.json']);
    writeFileSync(join(folder, 'old.webp'), '');
    expect(save(files, folder)).toEqual(['old.webp']);
    expect(outdated(files, folder)).toEqual([]);
  });

  it('takes the files of the folder in the order of their names', async () => {
    const folder = join(OUT, 'drawings');
    mkdirSync(folder, { recursive: true });
    const drawing = entity({ ticks: 1, body: 'rrr\nrrr' }, { palette: { r: RAMPS.chili[2] } });
    for (const name of ['wasp', 'Zeta', 'ant'])
      writeFileSync(
        join(folder, `${name}.ts`),
        `export default ${JSON.stringify({ ...drawing, provisional: name === 'ant' })};`,
      );
    const { clips: all, provisional } = await draw(folder);
    expect(all.map(({ name }) => name)).toEqual(['Zeta.go', 'ant.go', 'wasp.go']);
    expect(provisional).toEqual(new Set(['ant']));
    writeFileSync(join(folder, 'b.ts'), 'export const drawing = 1;');
    await expect(draw(folder)).rejects.toThrow('b.ts: falta export default');
  });
});

describe('the palette', () => {
  const [light, shade] = [RAMPS.corn[4], RAMPS.corn[0]];
  const palette = { l: light, d: shade, s: SHADOW, r: '#ff0000' };
  const check = (clip: ClipDrawing, more?: Partial<EntityDrawing>): void =>
    checkColors(read(clip, { palette, ...more }));

  it('rejects any other colour, wherever it comes from, and says where it is', () => {
    expect(() => check({ ticks: 1, ground: 'sss\n...', body: 'lll\nddd' })).not.toThrow();
    expect(() => check({ ticks: 1, body: ['lll\nddd', 'lll\ndrd'] })).toThrow(
      'bug.go: capa body, fotograma 1, columna 1, fila 1: #ff0000 no está en art/palette.ts',
    );
    // Almost the shadow: what differs is how much it lets through.
    expect(() => check({ ticks: 1, ground: 'aaa\n...' }, { palette: { a: '#0f0a2480' } })).toThrow('#0f0a2480');
    const size = { width: 3, height: 3 };
    const dot = { ticks: 1, body: '...\n.l.\n...' };
    expect(() => check(dot, { size, outline: INK })).not.toThrow();
    expect(() => check(dot, { size, outline: '#000000' })).toThrow('columna 1, fila 0: #000000');
  });

  it('is for every drawing but those that will not stay', async () => {
    const folder = join(OUT, 'colours');
    mkdirSync(folder, { recursive: true });
    const drawing = entity({ ticks: 1, body: 'rrr\nrrr' });
    const file = (name: string, more: object): void =>
      writeFileSync(join(folder, name), `export default ${JSON.stringify({ ...drawing, ...more })};`);
    file('bug.ts', { provisional: true });
    expect((await draw(folder)).clips).toHaveLength(1);
    file('stays.ts', {});
    await expect(draw(folder)).rejects.toThrow('stays.go: capa body, fotograma 0, columna 0, fila 0: #ff0000');
  });

  it('writes its colours in one way only, so that one is not in it twice', () => {
    for (const color of COLORS) expect(color).toMatch(/^#([\da-f]{6}|[\da-f]{8})$/);
  });
});

describe('the strip of a clip', () => {
  const atlas = pack([read({ ticks: [3, 6], impact: 1, ground: 'sss\nsss', body: 'r.. ..g\nr.. ..g' })]);

  it('has a column for each frame and a row for each layer, with the blow in red', () => {
    const { png, rows } = stripOf('bug.go', atlas);
    expect(rows).toEqual(['todo, de día', 'todo, de noche y sin luces', 'ground', 'body']);
    const { width, height, data } = PNG.sync.read(png);
    const at = (x: number, y: number): string =>
      data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3).toString('hex');
    // Two pixels of margin on each side, at 8 times the size, and a border of 2.
    const cell = { width: 7 * 8 + 4, height: 6 * 8 + 4 };
    expect([width, height]).toEqual([2 * cell.width, 30 + 4 * cell.height]);
    const pixel = (frame: number, row: number, x: number, y: number): string =>
      at(frame * cell.width + 2 + (x + 2) * 8 + 4, 30 + row * cell.height + 2 + (y + 2) * 8 + 4);
    expect([pixel(0, 3, 0, 0), pixel(0, 3, 2, 0), pixel(1, 3, 2, 0)]).toEqual(['ff0000', '8a8a92', '00ff00']);
    // At night the body keeps more light than the ground.
    expect([pixel(0, 0, 0, 0), pixel(0, 1, 0, 0)]).toEqual(['ff0000', '9e0000']);
    expect([at(0, 40), at(cell.width, 40)]).toEqual(['1b1b1f', 'ff3030']);
  });

  it('is what pnpm ver clip leaves, with its times', () => {
    const text = showClip(['bug.go'], [pack([]), atlas], OUT);
    expect(text).toContain('2 fotogramas · 300 ms · golpe en el fotograma 1: 100 ms antes y 200 ms después');
    expect(readFileSync(join(OUT, 'bug.go.png'))).toEqual(stripOf('bug.go', atlas).png);
    expect(() => showClip([], [atlas], OUT)).toThrow('clips: bug.go');
    expect(() => showClip(['bug.fly'], [atlas], OUT)).toThrow('clips: bug.go');
  });
});

describe('the threads that draw and compress', () => {
  /** A folder with those drawings, each one of a single pixel. */
  function folderWith(drawings: Record<string, string>): string {
    const folder = join(OUT, 'threads');
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder);
    for (const [name, source] of Object.entries(drawings)) writeFileSync(join(folder, `${name}.ts`), source);
    return folder;
  }
  const dot = (more = '', before = ''): string =>
    `${before}\nexport default { pack: 'start', size: { width: 1, height: 1 }, feet: { x: 0, y: 1 }, ` +
    `palette: { r: '${INK}' }, clips: { go: { ticks: 1, body: 'r' } }, ${more} };`;

  it('give the drawings in the order of their letters, whatever each one takes', async () => {
    const slow = dot('', 'await new Promise((done) => setTimeout(done, 300));');
    const folder = folderWith({ d: dot(), a: slow, c: dot('provisional: true'), b: dot() });
    const { clips, provisional } = await draw(folder);
    expect(clips.map(({ name }) => name)).toEqual(['a.go', 'b.go', 'c.go', 'd.go']);
    expect([...provisional]).toEqual(['c']);
    expect([...clips[0].layers.body![0].data]).toEqual([...readColor(INK)]);
  });

  it('say what is wrong with a drawing, and do not wait for one that takes its thread away', async () => {
    await expect(draw(folderWith({ a: dot(), b: dot("clips: { go: { ticks: 1, body: 'z' } }") }))).rejects.toThrow(
      'b.go: capa body',
    );
    await expect(draw(folderWith({ a: dot(), b: dot('', 'process.exit(3);') }))).rejects.toThrow('código 3');
  });

  it('ask for each job when there is somebody for it, and compress the same as without them', async () => {
    const sheets = [3, 1, 2, 5, 4].map((side) => {
      const sheet = createPicture(side, side);
      sheet.data.fill(255);
      return sheet;
    });
    const asked: number[] = [];
    const all = await share(sheets.length, (i) => {
      asked.push(i);
      return { sheet: sheets[i] };
    });
    expect(asked).toEqual([0, 1, 2, 3, 4]);
    expect(all.map((bytes) => Buffer.from(bytes).toString('hex'))).toEqual(
      await Promise.all(sheets.map(async (sheet) => Buffer.from(await encode(sheet)).toString('hex'))),
    );
  });
});

const arte = (...args: string[]) =>
  spawnSync(process.execPath, [join(ROOT, 'scripts/arte.ts'), ...args], { encoding: 'utf8' });
// `verify` does it apart. Here it is what tells `pnpm romper` that the brush paints something else, painting all
// the drawings while it counts the lines it goes through.
it.skipIf(process.env.ARTE_CHECKED)('pnpm arte --ci passes with the atlases of the repository', () => {
  expect(arte('--ci')).toMatchObject({ status: 0, stderr: '' });
});
it('pnpm arte explains itself', () => {
  const { status, stderr } = arte('pintar');
  expect(status).toBe(1);
  expect(stderr).toContain('uso: pnpm arte');
});
