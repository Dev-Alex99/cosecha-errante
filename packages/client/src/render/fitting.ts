/** What the last frame was drawn for: the window, the zoom, the monitor it is on and what there is to see. */
export class Fitting {
  /** All of the beast was seen, as in the menu. */
  inMenu = true;
  private width = 0;
  private height = 0;
  private ratio = 0;
  private byTouch = false;

  /** Whether nothing has changed since then. Ask in every frame: not every browser says when the zoom or the monitor do. */
  fits(inMenu: boolean, byTouch: boolean): boolean {
    return (
      this.width === innerWidth &&
      this.height === innerHeight &&
      this.ratio === devicePixelRatio &&
      this.inMenu === inMenu &&
      this.byTouch === byTouch
    );
  }

  take(inMenu: boolean, byTouch: boolean): void {
    this.width = innerWidth;
    this.height = innerHeight;
    this.ratio = devicePixelRatio;
    this.inMenu = inMenu;
    this.byTouch = byTouch;
  }
}
