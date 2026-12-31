import type { BiomeId } from '@ce/shared';
import { airOf, type AirName } from '../../sound/airs.ts';
import type { Picture } from '../pixels.ts';
import { clouds, paintCountry, type Country, type Stamps } from './country.ts';
import { PAINTERS } from './index.ts';

export interface Order {
  biome: BiomeId;
  stamps: Stamps;
  /** What is heard there, which also takes a while to work out. */
  air: AirName;
}
export interface Painted extends Country {
  biome: BiomeId;
  clouds: Picture;
  wave: Float32Array<ArrayBuffer>;
}

/** Without the types of a worker, which do not go together with those of a page. */
interface Desk {
  onmessage: ((order: MessageEvent<Order>) => void) | null;
  postMessage(painted: Painted, moved: Transferable[]): void;
}
const desk = self as unknown as Desk;
desk.onmessage = ({ data: { biome, stamps, air } }) => {
  const painted = { biome, ...paintCountry(PAINTERS[biome], stamps), clouds: clouds(), wave: airOf(air) };
  const { land, shell, wave } = painted;
  desk.postMessage(painted, [land.data.buffer, shell.data.buffer, painted.clouds.data.buffer, wave.buffer]);
};
