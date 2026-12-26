import { BARN, CROPS, ENEMIES, PICKUP, TICK_RATE, roomIn, type Snapshot } from '@ce/shared';
import { ENEMY_CARDS } from './entities/index.ts';

// What the rules ask the player to notice, in words.

/** Names the plant that nobody attends, or says how many. Empty if there are none. */
export function alarmText({ enemies }: Snapshot): string {
  let loose = 0,
    name = '';
  for (const { kind, state } of enemies.values()) {
    const def = ENEMIES[kind];
    if (!ENEMY_CARDS[kind].alarms?.[state] || def.family !== 'awakened') continue;
    loose++;
    name = CROPS[def.crop].name;
  }
  if (loose === 0) return '';
  return loose === 1 ? `¡${name} va al corazón! Acércate` : `¡${loose} plantas van al corazón! Acércate`;
}

export const storeText = (stock: readonly number[]): string =>
  roomIn(stock) > 0
    ? `Almacén ${BARN - roomIn(stock)}/${BARN}`
    : `Almacén lleno · lo que no cabe cae al suelo y dura ${PICKUP.life / TICK_RATE} s`;

/** What a harvest leaves on the ground, or nothing if it all fits. */
export function spillText(units: number, stock: readonly number[]): string {
  const room = roomIn(stock);
  if (units <= room) return '';
  return room === 0 ? ' · al suelo: no cabe' : ` · caben ${room} de ${units}`;
}
