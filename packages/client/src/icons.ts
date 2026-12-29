import type { Assets, ClipName } from './art/atlas.ts';

/** Drawings of the game on the page. Those whose pack is still on its way are painted when it arrives. */
export class Icons {
  private readonly late = new Map<HTMLCanvasElement, ClipName>();
  private readonly assets: Assets;

  constructor(assets: Assets) {
    this.assets = assets;
  }

  /** In the middle, without changing its size. */
  paint(on: HTMLCanvasElement, clip: ClipName): void {
    const g = on.getContext('2d')!,
      picture = this.assets.image(clip);
    g.clearRect(0, 0, on.width, on.height);
    if (!picture) {
      this.late.set(on, clip);
      return;
    }
    this.late.delete(on);
    g.drawImage(picture, Math.floor((on.width - picture.width) / 2), Math.floor((on.height - picture.height) / 2));
  }

  /** One that is new, with room for that many pixels. */
  make(clip: ClipName, side: number): HTMLCanvasElement {
    const icon = document.createElement('canvas');
    icon.width = icon.height = side;
    this.paint(icon, clip);
    return icon;
  }

  retry(): void {
    for (const [on, clip] of this.late) this.paint(on, clip);
  }
}
