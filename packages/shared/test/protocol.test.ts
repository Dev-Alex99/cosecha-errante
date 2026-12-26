import { describe, expect, it } from 'vitest';
import { parseCommand } from '../src/index.ts';

describe('órdenes de texto', () => {
  it('acepta cada orden y descarta los campos que no conoce', () => {
    const parse = (o: object): unknown => parseCommand(JSON.stringify({ ...o, extra: { a: 1 } }));
    for (const command of [
      { t: 'create', name: 'Ana' },
      { t: 'join', name: '', code: 'ABCD' },
      { t: 'resume', code: 'ABCD', token: 'f00d' },
      { t: 'start' },
      { t: 'restart' },
    ])
      expect(parse(command)).toEqual(command);
  });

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
    '{"t":"create"}',
    '{"t":"create","name":7}',
    '{"t":"join","name":"x"}',
    '{"t":"join","name":"x","code":["ABCD"]}',
    '{"t":"join","code":{"toString":null,"valueOf":null}}',
    '{"t":"join","name":"x","code":{"toString":null,"valueOf":null}}',
    '{"t":"resume","code":"ABCD"}',
    '{"t":"resume","code":{"toString":null},"token":"x"}',
    '{"t":"resume","code":"ABCD","token":null}',
    '[[[',
  ])('rechaza %s', (text) => {
    expect(parseCommand(text)).toBeNull();
  });
});
