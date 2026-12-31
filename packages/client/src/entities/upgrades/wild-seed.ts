import { WILD } from '@ce/shared';
import type { UpgradeCard } from '../card.ts';

export const wildSeed: UpgradeCard = {
  icon: 'crafted.wildSeed',
  text: () => `Lo que riegas, inquieto, da ${WILD.more} más`,
  loses: () => `Si despierta, ${Math.round((WILD.life - 1) * 100)}% más de vida`,
};
