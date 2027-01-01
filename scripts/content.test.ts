import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { encodeCommand } from '../packages/shared/src/index.ts';
import type * as Orders from '../packages/shared/src/orders.ts';
import type * as Protocol from '../packages/shared/src/protocol.ts';

// A new id without all its pieces must not compile. Here with the real files, on a copy with one more id.
const ROOT = resolve(import.meta.dirname, '..');
const LAB = join(ROOT, '.verify/content-test');
const VERSIONS = join(ROOT, '.verify/content-versions');
const IDS = 'packages/shared/src/content/ids.ts';

afterAll(() => {
  for (const dir of [LAB, VERSIONS]) rmSync(dir, { recursive: true, force: true });
});

type Change = [file: string, from: string, to: string];

/** A copy of the game for some cases that must not compile, each one in files of its own. */
interface Copy {
  changes: Change[];
  /** All the files that must not compile. */
  files: Set<string>;
}
const copies: Copy[] = [];
/** What the compiler said of each copy. */
let found: string[][];

/**
 * Asks for a copy with those changes, where only `files` must not compile, and gives how to read inside a test which ones
 * did not. To compile the game is what costs, so a case shares its copy with others that fail somewhere else. Any other
 * file that fails there is seen in all of them.
 */
function broken(files: string[], ...changes: Change[]): { files: string[]; seen: () => string[] } {
  const touched = (copy: Copy): boolean =>
    copy.files.size === 0 ||
    files.some((file) => copy.files.has(file)) ||
    changes.some(([file]) => copy.changes.some(([other]) => other === file));
  let at = copies.findIndex((copy) => !touched(copy));
  if (at < 0 || files.length === 0) at = copies.push({ changes: [], files: new Set() }) - 1;
  const copy = copies[at];
  copy.changes.push(...changes);
  for (const file of files) copy.files.add(file);
  return { files, seen: () => found[at].filter((file) => files.includes(file) || !copy.files.has(file)) };
}

/** A copy of what the client needs to compile, with those changes. */
function copyWith(dir: string, changes: Change[]): void {
  for (const path of ['tsconfig.base.json', 'packages/shared/tsconfig.json', 'packages/shared/src'])
    cpSync(join(ROOT, path), join(dir, path), { recursive: true });
  // The compiler does not read the sounds, and they weigh more than all the rest.
  const filter = (path: string): boolean => !/\.(webm|m4a|csv)$/.test(path);
  cpSync(join(ROOT, 'packages/client/src'), join(dir, 'packages/client/src'), { recursive: true, filter });
  symlinkSync(join(ROOT, 'packages/client/node_modules'), join(dir, 'packages/client/node_modules'));
  const config = JSON.parse(readFileSync(join(ROOT, 'packages/client/tsconfig.json'), 'utf8')) as {
    compilerOptions: object;
  };
  // The copy of shared, not the one in node_modules.
  Object.assign(config.compilerOptions, { paths: { '@ce/shared': ['../shared/src/index.ts'] } });
  writeFileSync(join(dir, 'packages/client/tsconfig.json'), JSON.stringify({ ...config, include: ['src'] }));
  change(dir, changes);
}

function change(dir: string, changes: Change[]): void {
  for (const [file, from, to] of changes) {
    const text = readFileSync(join(dir, file), 'utf8');
    if (!text.includes(from)) throw new Error(`${file} no longer contains "${from}": update this test`);
    writeFileSync(join(dir, file), text.replace(from, to));
  }
}

const CHILI = 'packages/shared/src/content/enemies/awakened-chili.ts';
const CARDS = 'client/src/entities/index.ts';
const GIFTS = 'client/src/entities/gifts.ts';
const COMING = 'client/src/coming.ts';
const BANES = 'client/src/entities/banes.ts';
const STAND_IN = 'client/src/entities/stand-in.ts';
const MINDS = 'shared/src/content/minds/index.ts';
const ENTITIES = 'packages/shared/src/entities.ts';
const REGISTRY = 'shared/src/content/index.ts';
const VOLCANO = 'shared/src/content/biomes/volcano.ts';
const TICK_LINE = '  [Parasite.Tick]: tick,\n';

/** The protocol of a copy of shared with those changes. */
async function protocolWith(name: string, ...changes: Change[]): Promise<typeof Protocol & typeof Orders> {
  const copy = join(VERSIONS, name);
  cpSync(join(ROOT, 'packages/shared/src'), join(copy, 'packages/shared/src'), { recursive: true });
  change(copy, changes);
  const load = (file: string): Promise<unknown> => import(pathToFileURL(join(copy, 'packages/shared/src', file)).href);
  return { ...((await load('protocol.ts')) as typeof Protocol), ...((await load('orders.ts')) as typeof Orders) };
}

describe('a tab that was open before a deploy', () => {
  const JOIN = { t: 'join', name: 'Ana', code: 'ABCD' } as const;
  const registry = `packages/${REGISTRY}`;

  it.each<[string, ...Change[]]>([
    ['crop', [IDS, 'Crop = {', 'Crop = { New: 99,'], [registry, '[Crop.Corn]: corn,', '[Crop.Corn]: corn, 99: corn,']],
    [
      'parasite',
      [IDS, 'Parasite = {', 'Parasite = { New: 99,'],
      [registry, '[Parasite.Tick]: tick,', '[Parasite.Tick]: tick, 99: tick,'],
    ],
    ['awakened plant', [IDS, 'Awakened = {', 'Awakened = { New: 99,']],
    ['boss', [IDS, 'Boss = {', 'Boss = { New: 99,']],
    ['shot', [IDS, 'Shot = {', 'Shot = { New: 99,']],
    ['upgrade', [IDS, 'Upgrade = {', 'Upgrade = { New: 99,']],
    ['biome', [IDS, 'Biome = {', 'Biome = { New: 99,']],
    ['state of an enemy', [CHILI, 'walk: {},', 'walk: {}, New: {},']],
  ])('is told to reload if the server has a new %s, without raising any number', async (name, ...changes) => {
    const server = await protocolWith(name, ...changes);
    expect(server.parseCommand(encodeCommand(JOIN))).toBe('outdated');
    expect(server.parseCommand(server.encodeCommand(JOIN))).toEqual(JOIN);
  });

  it('still gets in if the content is the same', async () => {
    const server = await protocolWith('same');
    expect(server.parseCommand(encodeCommand(JOIN))).toEqual(JOIN);
  });
});

describe('an id does not compile', () => {
  beforeAll(() => {
    rmSync(LAB, { recursive: true, force: true });
    copies.forEach(({ changes }, i) => copyWith(join(LAB, String(i)), changes));
    const tsc = join(ROOT, 'node_modules/.bin/tsc');
    const projects = copies.map((_, i) => `${i}/packages/client`);
    const { stdout } = spawnSync(tsc, ['--build', ...projects, '--pretty', 'false'], { cwd: LAB, encoding: 'utf8' });
    const errors = [...stdout.matchAll(/^(\d+)\/packages\/(\S+?)\(/gm)];
    found = copies.map((_, i) =>
      [...new Set(errors.filter(([, at]) => Number(at) === i).map(([, , file]) => file))].toSorted(),
    );
  });

  it.each([
    [
      'a crop without its file, its awakened plant, its card, its barrow, its place on the hill or what the seedhouse says of it',
      broken(
        [
          CARDS,
          'client/src/entities/worn.ts',
          'client/src/hill/colossus.ts',
          'client/src/seed-choice.ts',
          'shared/src/content/ids.ts',
          REGISTRY,
        ],
        [IDS, 'Crop = {', 'Crop = { New: 99,'],
      ),
    ],
    [
      'a parasite without its file, what it does, its card or its thorns',
      broken([CARDS, REGISTRY, MINDS], [IDS, 'Parasite = {', 'Parasite = { New: 99,']),
    ],
    [
      'a boss without its file, what it does, when its part is asked for, how its life is seen, how it is seen until then or its name at the end',
      broken(
        [COMING, BANES, STAND_IN, 'client/src/telling.ts', REGISTRY, MINDS],
        [IDS, 'Boss = {', 'Boss = { New: 99,'],
      ),
    ],
    [
      // It would travel with the start.
      'a boss with what it does in the file of its numbers',
      broken(
        ['shared/src/content/enemies/ember-colossus.ts'],
        ['packages/shared/src/content/enemies/ember-colossus.ts', '  rooted: true,', '  rooted: true,\n  think() {},'],
      ),
    ],
    [
      'a boss with its card among those that everybody waits for',
      broken(
        [CARDS],
        [`packages/${CARDS}`, '  [EnemyKind.Tick]: tick,', '  [EnemyKind.Tick]: tick,\n  [EnemyKind.NestQueen]: tick,'],
      ),
    ],
    ['a shot without its file or its card', broken([CARDS, REGISTRY], [IDS, 'Shot = {', 'Shot = { New: 99,'])],
    ['an upgrade without its file', broken([GIFTS, REGISTRY], [IDS, 'Upgrade = {', 'Upgrade = { New: 99,'])],
    [
      'a biome without its file, its painter, its card, its place on the map, what its vote says, its land and its flowers at the end, or its name in the address',
      broken(
        [
          'client/src/art/biomes/index.ts',
          'client/src/entities/biomes/index.ts',
          GIFTS,
          'client/src/epilogue/lands.ts',
          'client/src/growth/ending.ts',
          'client/src/growth/journey.ts',
          'client/src/tour.ts',
          REGISTRY,
        ],
        [IDS, 'Biome = {', 'Biome = { New: 99,'],
      ),
    ],
    [
      'a biome without what the players are told of it',
      broken([VOLCANO], [`packages/${VOLCANO}`, '  rule: ', '  // ']),
    ],
    [
      'an awakened plant without its crop, its file, what it does or its card',
      broken(
        // And the thorns that it keeps if it was sown wild.
        [CARDS, 'client/src/render/brambles.ts', 'shared/src/content/ids.ts', REGISTRY, MINDS],
        [IDS, 'Awakened = {', 'Awakened = { New: 99,'],
      ),
    ],
    [
      'two pieces with the same id, as when two branches take the same one',
      broken(
        [REGISTRY],
        [IDS, 'Parasite = {', 'Parasite = { New: 0,'],
        [`packages/${REGISTRY}`, TICK_LINE, `${TICK_LINE}  [Parasite.New]: tick,\n`],
      ),
    ],
    [
      'a piece in the place of another family',
      // Its states are others, so its card does not fit either.
      broken(
        ['client/src/entities/enemies/tick.ts', REGISTRY],
        [`packages/${REGISTRY}`, '[Parasite.Tick]: tick', '[Parasite.Tick]: awakenedCorn'],
      ),
    ],
  ])('%s', (_, { files, seen }) => {
    expect(seen()).toEqual(files);
  });

  const card = (name: string): string => `client/src/entities/${name}.ts`;
  it.each([
    [
      'a state of an enemy',
      broken(
        [card('enemies/awakened-chili')],
        [CHILI, "'walk' |", "'walk' | 'New' |"],
        [CHILI, 'walk: {},', 'walk: {}, New: {},'],
      ),
    ],
    ['an event', broken([card('events')], [ENTITIES, 'Ev = {', 'Ev = { New: 99,'])],
    [
      'a stage of the plants',
      broken([card('card')], ['packages/shared/src/config.ts', 'Stage = {', 'Stage = { New: 99,']),
    ],
    ['what a player does', broken([card('player')], [ENTITIES, 'Deed = {', 'Deed = { New: 99,'])],
  ])('%s without saying how it looks and sounds', (_, { files, seen }) => {
    expect(seen()).toEqual(files);
  });

  const CARDS_WITHOUT: [what: string, card: string, from: string, to: string][] = [
    ['the look of a state', 'enemies/awakened-chili', "walk: play('awakened-chili.walk', 'awakened-chili.rest'),", ''],
    ['the sound of a state', 'enemies/awakened-chili', "brace: 'chiliWarn',", ''],
    ['the light of an enemy', 'enemies/tick', 'light: null,', ''],
    ['the look of a stage', 'crops/common', 'ripe: play(`${fruit}.ripe`),', ''],
    ['the sound of using a crop', 'crops/corn', "sound: 'burst',", ''],
    ['the sound of a shot', 'enemies/wasp', "sound: 'waspSpit',", ''],
    ['what is seen of an event', 'events', "show: null, clip: null, sound: 'night'", "clip: null, sound: 'night'"],
    ['the gesture of what a player does', 'player', "gesture: seen('player.water'), ", ''],
    ['what burning is like', 'enemies/common', 'burning: BURNING,', ''],
    ['the sound of what a player does', 'player', "show: null, clip: null, sound: 'dash'", 'show: null'],
  ];
  it.each(
    CARDS_WITHOUT.map(
      ([what, name, from, to]) => [what, broken([card(name)], [`packages/${card(name)}`, from, to])] as const,
    ),
  )('a card without %s', (_, { files, seen }) => {
    expect(seen()).toEqual(files);
  });

  const asItIs = broken([]);
  it('nothing else: the content as it is compiles', () => {
    expect(asItIs.seen()).toEqual([]);
  });
});
