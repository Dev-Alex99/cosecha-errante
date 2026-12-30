import type { BiomeId } from '@ce/shared';
import type { Picture } from '../pixels.ts';
import { clouds, paintCountry, type Country, type Stamps } from './country.ts';
import { PAINTERS } from './index.ts';

export interface Order {
  biome: BiomeId;
  stamps: Stamps;
}
export interface Painted extends Country {
  biome: BiomeId;
  clouds: Picture;
}

/** Without the types of a worker, which do not go together with those of a page. */
interface Desk {
  onmessage: ((order: MessageEvent<Order>) => void) | null;
  postMessage(painted: Painted, moved: Transferable[]): void;
}
const desk = self as unknown as Desk;
desk.onmessage = ({ data: { biome, stamps } }) => {
  const painted = { biome, ...paintCountry(PAINTERS[biome]!, stamps), clouds: clouds() };
  desk.postMessage(
    painted,
    [painted.land, painted.shell, painted.clouds].map(({ data }) => data.buffer),
  );
};
