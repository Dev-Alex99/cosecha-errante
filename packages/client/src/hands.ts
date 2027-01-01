import {
  BIOMES,
  BOONS,
  ENEMIES,
  RUINS,
  UPGRADES,
  computeShell,
  computeStats,
  type BiomeId,
  type BoonId,
  type RunState,
} from '@ce/shared';
import type { ClipName } from './art/atlas.ts';
import { withKey } from './alerts.ts';
import type { Hand } from './cards.ts';
import type { Choice, Waiting } from './choices.ts';
import type { Crossroads, Told } from './council.ts';
import type { Act } from './entities/card.ts';
import { BOON_CARDS, ROAD_CARDS, UPGRADE_CARDS, type OfferedId } from './entities/gifts.ts';
import { onlyKnownRun } from './known.ts';

/**
 * All that this player can choose now, in the order in which the key opens it. The shell goes first, because it does not
 * wait, and where to go from the village, after what is only theirs. Once they have said what they want of what is for all,
 * last: they can still change their mind.
 */
export function handsOf(run: RunState, me: number, { standing, council, crossroads }: Waiting): Hand<Choice>[] {
  const { boons, players, village } = onlyKnownRun(run);
  const stats = players.find(({ id }) => id === me)?.upgrades ?? [],
    before = computeStats(stats),
    shell = computeShell(boons, village);
  // Alone there is nobody to agree with: what one says is what is done.
  const votes = (says: (player: (typeof players)[number]) => boolean): number[] =>
    players.length > 1 ? players.filter(says).map(({ id }) => id) : [];
  const own: Hand<Choice> = {
    key: 'own',
    title: 'Para ti',
    cards: standing.offer.map((id) => ({
      id: { upgrade: id },
      icon: UPGRADE_CARDS[id].icon,
      name: UPGRADES[id].name,
      only: UPGRADES[id].crafted === undefined ? undefined : '(taller: solo una)',
      text: UPGRADE_CARDS[id].text(before, computeStats([...stats, id])),
      loses: UPGRADE_CARDS[id].loses?.(before, computeStats([...stats, id])),
    })),
  };
  const all: Hand<Choice> = {
    key: 'shell',
    title: 'Para el caparazón',
    cards: (council?.choice ?? []).map((id) => ({
      id: { boon: id },
      icon: BOON_CARDS[id].icon,
      name: BOONS[id].name,
      text: BOON_CARDS[id].text(shell, computeShell([...boons, id], village)),
      votes: votes(({ vote }) => vote === id),
    })),
  };
  const roads: Hand<Choice> = {
    key: 'road',
    title: 'La próxima tierra',
    cards: (crossroads?.roads ?? []).map((id) => ({
      id: { road: id },
      icon: ROAD_CARDS[id].icon,
      name: BIOMES[id].name,
      text: roadText(id),
      aside: ROAD_CARDS[id].means,
      land: { id, behind: ROAD_CARDS[id] },
      votes: votes(({ road }) => road === id),
    })),
  };
  const said = [...(council?.mine === null ? [] : [all]), ...(crossroads?.mine === null ? [] : [roads])],
    waits = [all, own, roads].filter((hand) => !said.includes(hand));
  return [...waits, ...said].filter(({ cards }) => cards.length > 0);
}

/** How the farm is there, what it means for whoever takes theirs, and who guards the pass. */
function roadText(id: BiomeId): string {
  const { rule, boss } = BIOMES[id],
    farm = rule ?? 'como al principio del viaje';
  const waits = boss === null ? '' : `. Jefe: ${ENEMIES[boss].name}`;
  return `${farm.charAt(0).toUpperCase()}${farm.slice(1)}${ROAD_CARDS[id].means}${waits}`;
}

/** What the team has just got: what is seen and where, and what it changes. */
export function gainOf(
  boons: readonly BoonId[],
  village = RUINS,
): { gained: Act; at: { readonly x: number; readonly y: number }; text: string } {
  const card = BOON_CARDS[boons.at(-1)!],
    text = card.text(computeShell(boons.slice(0, -1), village), computeShell(boons, village));
  return { gained: card.gained, at: card.at, text };
}

export const iconOf = (id: OfferedId): ClipName => UPGRADE_CARDS[id].icon;

/** What they can still say, or where the team goes with what everybody has said: it may be somewhere else. */
export function tellRoad(crossroads: Crossroads | null, next: boolean): Told | null {
  if (!crossroads) return null;
  const { mine, goes } = crossroads,
    land = goes === null ? '' : `Próxima tierra: ${BIOMES[goes].name}`;
  const says =
    mine === null || goes === null
      ? 'Elige adónde va la bestia'
      : mine === goes
        ? land
        : `Pides ${BIOMES[mine].name} · ${land}`;
  return { ...crossroads, says: withKey(next, says) };
}
