import { isDifficulty } from './config.ts';
import { isBiome, isBoon, isFeat, isGuest, isUpgrade } from './content/index.ts';
import type { PlayerInput } from './movement.ts';
import { isSeeds } from './seeds.ts';
import { INPUT_BYTES, PROTOCOL_VERSION, type ClientMessage, type GameCommand } from './protocol.ts';

// How whoever runs the game reads what the players send. How they write it is in protocol.ts.

/** How to read each one from what arrives, or null if a field is not what it should be. */
const GAME_COMMANDS: {
  readonly [T in GameCommand['t']]: (raw: Record<string, unknown>) => Extract<GameCommand, { t: T }> | null;
} = {
  start: () => ({ t: 'start' }),
  restart: () => ({ t: 'restart' }),
  anew: () => ({ t: 'anew' }),
  difficulty: ({ difficulty }) => (isDifficulty(difficulty) ? { t: 'difficulty', difficulty } : null),
  seeds: ({ seeds }) => (isSeeds(seeds) ? { t: 'seeds', seeds } : null),
  guest: ({ guest }) => (isGuest(guest) ? { t: 'guest', guest } : null),
  hat: ({ hat }) => (hat === null || isFeat(hat) ? { t: 'hat', hat } : null),
  upgrade: ({ upgrade }) => (isUpgrade(upgrade) ? { t: 'upgrade', upgrade } : null),
  boon: ({ boon }) => (isBoon(boon) ? { t: 'boon', boon } : null),
  road: ({ road }) => (isBiome(road) ? { t: 'road', road } : null),
  ready: ({ ready }) => (typeof ready === 'boolean' ? { t: 'ready', ready } : null),
};

const isGameCommandName = (t: unknown): t is GameCommand['t'] =>
  typeof t === 'string' && Object.hasOwn(GAME_COMMANDS, t);

export const isGameCommand = (m: ClientMessage): m is GameCommand => isGameCommandName(m.t);

/** What is asked of a game that is already open, or null. Whoever plays alone only needs this. */
export const readGameCommand = (raw: Record<string, unknown>): GameCommand | null =>
  isGameCommandName(raw.t) ? GAME_COMMANDS[raw.t](raw) : null;

/**
 * Text comes from anyone: returns null unless it is a well-formed command, with only the fields the command has.
 * The commands that open a session check the version before anything else, because the rest may have changed with it.
 */
export function parseCommand(text: string): ClientMessage | 'outdated' | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const fields = raw as Record<string, unknown>;
  const { t, v, name, code, token, seat } = fields;
  if ((t === 'create' || t === 'join' || t === 'resume') && v !== PROTOCOL_VERSION) return 'outdated';
  if (isGameCommandName(t)) return readGameCommand(fields);
  switch (t) {
    case 'create':
      return typeof name === 'string' ? { t, name } : null;
    case 'join':
      if (typeof name !== 'string' || typeof code !== 'string') return null;
      return {
        t,
        name,
        code,
        ...(typeof seat === 'number' && { seat }),
        ...(typeof token === 'string' && { token }),
      };
    case 'resume':
      return typeof code === 'string' && typeof token === 'string' ? { t, code, token } : null;
    case 'leave':
      return { t };
    default:
      return null;
  }
}

export function decodeInput(b: Uint8Array): PlayerInput | null {
  if (b.byteLength !== INPUT_BYTES) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return {
    seq: v.getUint32(0),
    mx: v.getInt8(4),
    my: v.getInt8(5),
    ax: v.getInt16(6),
    ay: v.getInt16(8),
    buttons: v.getUint8(10),
    crop: v.getUint8(11),
  };
}
