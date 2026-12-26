import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GameHost, PROTOCOL_VERSION, Replay, World, encodeInput, type ServerMessage } from '@ce/shared';
import type { Client } from '../src/connection.ts';
import type { LogEvent } from '../src/log.ts';
import { codeVersion, readRecording, recordingSaver } from '../src/recordings.ts';
import { RoomManager } from '../src/rooms.ts';

let dir = '';
let log: LogEvent[] = [];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ce-recordings-'));
  log = [];
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true });
});

/** Two people play in a room whose game breaks at tick 50. Returns what each one received. */
function breakRoom(folder: string): ServerMessage[][] {
  vi.spyOn(World.prototype, 'walkSpeed').mockImplementation(function (this: World) {
    if (this.tick === 50) throw new Error('broken content');
    return 1;
  });
  const manager = new RoomManager(
    undefined,
    (event) => log.push(event),
    recordingSaver(folder, 'abc123', (event) => log.push(event)),
  );
  const inboxes: ServerMessage[][] = [[], []];
  const [a, b] = inboxes.map((inbox): Client => {
    const write: Client['write'] = (data) => {
      if (typeof data === 'string') inbox.push(JSON.parse(data) as ServerMessage);
    };
    return { address: '10.0.0.1', write, close: () => {} };
  });
  manager.onText(a, JSON.stringify({ v: PROTOCOL_VERSION, t: 'create', name: 'Penélope' }));
  const [code] = manager.rooms.keys();
  manager.onText(b, JSON.stringify({ v: PROTOCOL_VERSION, t: 'join', name: 'Bartolomé', code }));
  manager.onText(a, '{"t":"start"}');
  for (let seq = 1; manager.rooms.size > 0; seq++) {
    for (const client of [a, b])
      manager.onBinary(client, encodeInput({ seq, mx: 90, my: 0, ax: seq, ay: 9, buttons: 1, crop: 0 }));
    manager.step();
  }
  return inboxes;
}

it('a room that fails leaves a file that fails again in the same tick', () => {
  breakRoom(dir);
  const [file] = readdirSync(dir);
  expect(log.find((event) => event.event === 'error')).toMatchObject({
    message: 'broken content',
    recording: join(dir, file),
  });
  const { code, recording } = readRecording(join(dir, file));
  expect({ code, format: recording.format }).toEqual({ code: 'abc123', format: 1 });
  const game = new Replay(recording);
  expect(() => {
    while (game.next());
  }).toThrow('broken content');
  expect([game.world.tick, game.world.players.size]).toEqual([50, 2]);
});

it('the file has no names, tokens nor room code', () => {
  const inboxes = breakRoom(dir);
  const [file] = readdirSync(dir);
  const text = file + readFileSync(join(dir, file), 'utf8');
  const secrets = inboxes.flat().flatMap((message) => (message.t === 'welcome' ? [message.token, message.code] : []));
  expect(secrets).toHaveLength(4);
  // Without the calls, whose base64 could contain any four letters.
  const readable = text.replace(/"calls":"[^"]*"/, '');
  for (const secret of ['Penélope', 'Bartolomé', ...secrets]) expect(readable).not.toContain(secret);
  expect(Object.keys(JSON.parse(text.slice(file.length)) as object).toSorted()).toEqual(
    ['calls', 'code', 'complete', 'format', 'seed', 'snapshotEvery', 'tick'].toSorted(),
  );
});

it('if the file cannot be written, the log says so and the players still hear about it', () => {
  const blocked = join(dir, 'file');
  writeFileSync(blocked, '');
  const inboxes = breakRoom(blocked);
  expect(log.filter((event) => event.event === 'error')).toMatchObject([
    { message: expect.stringContaining('the recording was not saved') },
    { message: 'broken content', recording: undefined },
  ]);
  for (const inbox of inboxes) expect(inbox.at(-1)).toEqual({ t: 'error', reason: 'room-failed' });
});

it('keeps the last 50 files and never touches those of others', () => {
  const { recording } = new GameHost(2, () => 1);
  const save = recordingSaver(dir, 'abc123', (event) => log.push(event));
  writeFileSync(join(dir, 'notes.json'), '');
  const paths = Array.from({ length: 52 }, () => save(recording)!);
  const left = readdirSync(dir);
  expect(left).toHaveLength(51);
  expect(left).toContain('notes.json');
  expect(left.map((name) => join(dir, name))).toContain(paths.at(-1));
  expect(log).toEqual([]);
});

it('rejects a file that is not a recording', () => {
  const path = join(dir, 'x.json');
  for (const text of ['null', '{}', '{"format":1,"seed":-1,"tick":0,"snapshotEvery":1}', 'x']) {
    writeFileSync(path, text);
    expect(() => readRecording(path)).toThrow(/not a recording|JSON/);
  }
});

it('the version of the code is the commit, or what the deployment says', () => {
  expect(codeVersion()).toMatch(/^[0-9a-f]{40}(-dirty)?$/);
  vi.stubEnv('CODE_VERSION', 'v9');
  expect(codeVersion()).toBe('v9');
  vi.unstubAllEnvs();
});

it('the real server saves the recording where RECORDINGS_DIR says, with the commit', async () => {
  const shared = new URL('../../shared/src/index.ts', import.meta.url).href;
  const breakGame = `import { World } from '${shared}'; World.prototype.walkSpeed = () => { throw new Error('broken'); };`;
  const child = spawn(
    process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(breakGame)}`, join(import.meta.dirname, '../src/index.ts')],
    {
      env: { ...process.env, PORT: '0', LISTEN_HOST: '127.0.0.1', RECORDINGS_DIR: dir },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  try {
    let failure: LogEvent | undefined;
    for await (const line of createInterface({ input: child.stdout })) {
      const event = JSON.parse(line) as LogEvent;
      if (event.event === 'start') {
        const ws = new WebSocket(`ws://127.0.0.1:${event.port}/ws`);
        await once(ws, 'open');
        ws.send(JSON.stringify({ v: PROTOCOL_VERSION, t: 'create', name: 'Ana' }));
        ws.send(JSON.stringify({ t: 'start' }));
      }
      if (event.event !== 'error') continue;
      failure = event;
      break;
    }
    const [file] = readdirSync(dir);
    expect(failure).toMatchObject({ message: 'broken', recording: join(dir, file) });
    expect(readRecording(join(dir, file)).code).toBe(codeVersion());
  } finally {
    child.kill();
    await once(child, 'exit');
  }
});
