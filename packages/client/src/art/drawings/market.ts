import type { EntityDrawing } from '../drawing.ts';
import { PROP_FEET, PROP_SIZE, cart, stall } from '../village/props.ts';

// What there is to give away once there is enough for everybody.

const still = ({ body, ground }: ReturnType<typeof cart>) => ({ ticks: 1, body: body.on, ground: ground.on });

const drawing: EntityDrawing = {
  pack: 'village',
  size: PROP_SIZE,
  feet: PROP_FEET,
  clips: { cart: still(cart()), stall: still(stall()) },
};
export default drawing;
