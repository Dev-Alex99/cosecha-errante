import { Btn, USUAL_SEEDS, type PlayerInput, type Seeds } from '@ce/shared';

/** What starts each action: codes of KeyboardEvent, and `Mouse` with the number of the button. The hints name the first. */
export const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  left: ['KeyA', 'ArrowLeft'],
  down: ['KeyS', 'ArrowDown'],
  right: ['KeyD', 'ArrowRight'],
  fire: ['Mouse0'],
  use: ['Mouse2'],
  dash: ['Space'],
  interact: ['KeyE'],
  /** Opens and closes the choice of an upgrade. */
  upgrade: ['KeyQ'],
  /** At the village: the beast can go on. */
  ready: ['KeyR'],
  mute: ['KeyM'],
  volume: ['KeyV'],
  pause: ['Escape'],
  /** One for each crop that the beast carries, and for each card while there are some to choose from. */
  choose: USUAL_SEEDS.map((_, i) => `Digit${i + 1}`),
} as const satisfies Record<string, readonly string[]>;
export type Action = keyof typeof KEYS;

const NAMES: Readonly<Record<string, string>> = {
  Mouse0: 'Clic',
  Mouse2: 'Clic der.',
  Space: 'Espacio',
  Escape: 'Esc',
};
const nameOf = (code: string): string => NAMES[code] ?? code.replace(/^(Key|Digit)/, '');
/** What the player reads. */
export const keyName = (action: Action): string =>
  action === 'choose' ? KEYS.choose.map(nameOf).join(' ') : nameOf(KEYS[action][0]);
export const isKey = (action: Action, code: string): boolean => (KEYS[action] as readonly string[]).includes(code);
/** It has just been pressed, and by itself: with Ctrl or Cmd it is for the browser, which may reload the page. */
export const isPressed = (
  action: Action,
  { code, repeat, ctrlKey, metaKey }: Pick<KeyboardEvent, 'code' | 'repeat' | 'ctrlKey' | 'metaKey'>,
): boolean => isKey(action, code) && !repeat && !ctrlKey && !metaKey;

const BUTTONS = { fire: Btn.Fire, use: Btn.Use, interact: Btn.Interact, dash: Btn.Dash } as const;
/** These go on for as long as their key is down. */
const HELD = ['fire', 'use', 'interact'] as const;
/** Which bit of PointerEvent.buttons is each button. */
const POINTER = [
  ['Mouse0', 1],
  ['Mouse2', 2],
] as const;
/** What fits in the message, in units of the world. */
const FARTHEST = 2000;

/** All that a player wants to do in a tick. */
export type Intent = Omit<PlayerInput, 'seq'>;

/** Turns keyboard and pointer into what the player wants. A touch shorter than a tick is kept, so that none is lost. */
export class Controls {
  /** The one in the hand. It is always one of `seeds`. */
  crop: number = USUAL_SEEDS[0];
  private seeds: Seeds = USUAL_SEEDS;
  /** Whether that key, from 0, is now for something else than the crops. */
  choosesElse: (choice: number) => boolean = () => false;
  /** What is over the surface and only takes the main button: the others pass through it. */
  over: HTMLElement | null = null;
  private playing = false;
  private x = 0;
  private y = 0;
  private readonly held = new Set<string>();
  private tapped = 0;
  private readonly toWorld: (x: number, y: number) => { x: number; y: number };

  constructor(surface: HTMLElement, toWorld: Controls['toWorld']) {
    this.toWorld = toWorld;
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey) return;
      const choice = KEYS.choose.indexOf(e.code);
      // Held down, it would also take the crop of the card that it has just chosen.
      if (choice >= 0 && !e.repeat && !this.choosesElse(choice)) this.crop = this.seeds[choice];
      // They would scroll the page.
      if ((['up', 'left', 'down', 'right', 'dash'] as const).some((action) => isKey(action, e.code)))
        e.preventDefault();
      this.press(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    // It comes from the document. A touch that no tick has taken yet would come out on returning, much later.
    addEventListener('visibilitychange', () => this.release());

    for (const type of ['pointerdown', 'pointermove', 'pointerup'] as const)
      addEventListener(type, (e) => this.point(e, surface));
    // The browser takes the finger for itself, or it goes off the screen: there will be no `pointerup`.
    addEventListener('pointercancel', () => {
      for (const [code] of POINTER) this.held.delete(code);
    });
    addEventListener('contextmenu', (e) => {
      if (surface.contains(e.target as Node) || this.isOver(e)) e.preventDefault();
    });
    addEventListener(
      'wheel',
      (e) => {
        if (this.enabled) this.crop = this.after(e.deltaY > 0 ? 1 : -1);
      },
      { passive: true },
    );
  }

  /** What the keys and the wheel choose among. */
  carry(seeds: Seeds): void {
    this.seeds = seeds;
    if (!seeds.some((crop) => crop === this.crop)) this.crop = seeds[0];
  }
  private after(steps: number): number {
    const { seeds } = this;
    return seeds[(seeds.findIndex((crop) => crop === this.crop) + steps + seeds.length) % seeds.length];
  }

  /** Whether what is pressed is for the game. What was pressed before a menu does not come out after it. */
  get enabled(): boolean {
    return this.playing;
  }
  set enabled(on: boolean) {
    this.playing = on;
    if (!on) this.release();
  }

  private release(): void {
    this.held.clear();
    this.tapped = 0;
  }

  private press(code: string): void {
    this.held.add(code);
    for (const [action, button] of Object.entries(BUTTONS)) if (isKey(action as Action, code)) this.tapped |= button;
  }

  /**
   * With a button already down, browsers tell of the others with `pointermove`, not with `pointerdown` and `pointerup`:
   * so what counts is always the list of those that are down.
   */
  private point(e: PointerEvent, surface: HTMLElement): void {
    this.x = e.clientX;
    this.y = e.clientY;
    // It has only moved.
    if (e.button < 0) return;
    const canPress = this.enabled && surface.contains(e.target as Node),
      passes = this.enabled && this.isOver(e);
    for (const [code, bit] of POINTER)
      if (!(e.buttons & bit)) this.held.delete(code);
      else if ((canPress || (passes && code !== KEYS.fire[0])) && !this.held.has(code)) this.press(code);
  }

  private isOver({ target }: Event): boolean {
    return this.over?.contains(target as Node) ?? false;
  }

  private isDown(action: Action): boolean {
    return KEYS[action].some((code) => this.held.has(code));
  }

  /** What the player wants now. Every touch comes out once. */
  sample(): Intent {
    const at = this.toWorld(this.x, this.y);
    const aim = (n: number): number => Math.max(-FARTHEST, Math.min(FARTHEST, Math.round(n)));
    const intent = { mx: 0, my: 0, ax: aim(at.x), ay: aim(at.y), buttons: 0, crop: this.crop };
    const { tapped } = this;
    this.tapped = 0;
    if (!this.enabled) return intent;
    const x = Number(this.isDown('right')) - Number(this.isDown('left')),
      y = Number(this.isDown('down')) - Number(this.isDown('up'));
    const speed = x && y ? 90 : 127;
    intent.mx = x * speed;
    intent.my = y * speed;
    intent.buttons = tapped;
    for (const action of HELD) if (this.isDown(action)) intent.buttons |= BUTTONS[action];
    return intent;
  }
}
