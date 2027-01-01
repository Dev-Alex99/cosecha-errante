import type { Assets, ClipName } from '../art/atlas.ts';

const LAYERS = ['legs', 'body', 'team', 'mark'] as const;

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const one = document.createElement('canvas');
  Object.assign(one, { width, height });
  return [one, one.getContext('2d')!];
}

/** One moment of a player, with the colour of their team, in a canvas as small as it fits. */
export function portrait(
  assets: Pick<Assets, 'clip'>,
  clip: ClipName,
  moment: number,
  color: string,
  /** Pixels from the top of it, at most. */
  most = Infinity,
): HTMLCanvasElement {
  const { layers } = assets.clip(clip);
  const parts = LAYERS.flatMap((layer) => {
    const list = layers[layer] ?? [],
      frame = list[Math.min(moment, list.length - 1)];
    if (!frame) return [];
    const { texture, ax, ay } = frame,
      { x, y, width, height } = texture.frame;
    const left = Math.round(-ax * width),
      top = Math.round(-ay * height);
    return [{ layer, sheet: texture.source.resource as ImageBitmap, x, y, width, height, left, top }];
  });
  if (parts.length === 0) throw new Error(`${clip} is not here`);
  const left = Math.min(...parts.map((one) => one.left)),
    top = Math.min(...parts.map((one) => one.top));
  const [all, g] = canvas(
    Math.max(...parts.map((one) => one.left + one.width)) - left,
    Math.min(most, Math.max(...parts.map((one) => one.top + one.height)) - top),
  );
  for (const { layer, sheet, x, y, width, height, ...at } of parts) {
    const [one, on] = canvas(width, height);
    const draw = (): void => on.drawImage(sheet, x, y, width, height, 0, 0, width, height);
    draw();
    if (layer === 'team') {
      on.globalCompositeOperation = 'multiply';
      on.fillStyle = color;
      on.fillRect(0, 0, width, height);
      on.globalCompositeOperation = 'destination-in';
      draw();
    }
    g.drawImage(one, at.left - left, at.top - top);
  }
  return all;
}
