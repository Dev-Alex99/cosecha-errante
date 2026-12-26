import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, encodeCommand, parseCommand, type ClientMessage } from '../src/index.ts';

describe('órdenes de texto', () => {
  it('acepta cada orden y descarta los campos que no conoce', () => {
    const parse = (m: ClientMessage): unknown => parseCommand(encodeCommand(Object.assign({ extra: { a: 1 } }, m)));
    const commands: ClientMessage[] = [
      { t: 'create', name: 'Ana' },
      { t: 'join', name: '', code: 'ABCD' },
      { t: 'resume', code: 'ABCD', token: 'f00d' },
      { t: 'start' },
      { t: 'restart' },
      { t: 'leave' },
    ];
    for (const command of commands) expect(parse(command)).toEqual(command);
  });

  it.each(['create', 'join', 'resume'])(
    'sin la versión actual, %s pide recargar aunque el resto no se entienda',
    (t) => {
      const full = { t, name: 'Ana', code: 'ABCD', token: 'f00d' };
      for (const v of [undefined, null, PROTOCOL_VERSION - 1, PROTOCOL_VERSION + 1, String(PROTOCOL_VERSION), {}]) {
        expect(parseCommand(JSON.stringify({ ...full, v }))).toBe('outdated');
        expect(parseCommand(JSON.stringify({ t, v }))).toBe('outdated');
      }
    },
  );

  it.each([
    '',
    '{',
    'null',
    '42',
    '"start"',
    '[]',
    '["start"]',
    '{}',
    '{"t":"nope"}',
    '{"t":"toString"}',
    '{"t":["start"]}',
    '{"__proto__":{"t":"start"}}',
    '[[[',
  ])('rechaza %s', (text) => {
    expect(parseCommand(text)).toBeNull();
  });

  it.each<object>([
    { t: 'create' },
    { t: 'create', name: 7 },
    { t: 'join', name: 'x' },
    { t: 'join', name: 'x', code: ['ABCD'] },
    { t: 'join', code: { toString: null, valueOf: null } },
    { t: 'join', name: 'x', code: { toString: null, valueOf: null } },
    { t: 'resume', code: 'ABCD' },
    { t: 'resume', code: { toString: null }, token: 'x' },
    { t: 'resume', code: 'ABCD', token: null },
  ])('con la versión actual rechaza %j', (command) => {
    expect(parseCommand(JSON.stringify({ v: PROTOCOL_VERSION, ...command }))).toBeNull();
  });
});
