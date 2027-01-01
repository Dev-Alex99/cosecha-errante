import { Btn, type PlayerInput } from '@ce/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hands } from '../src/pad/hands.ts';
import { Pad, Pads, type PadButton } from '../src/pad/pads.ts';

/** A gamepad as the browser tells of it: a new object each time that something changes, as Chrome does. */
class Plastic {
  axes = [0, 0, 0, 0];
  values: number[] = Array.from({ length: 17 }, () => 0);
  /** One that is said to be down, without how much. */
  bare = -1;
  id: string;
  mapping: string;
  constructor(id = 'one', mapping = 'standard') {
    this.id = id;
    this.mapping = mapping;
  }
  seen(): Gamepad {
    const buttons = this.values.map((value, i) => ({
      value,
      pressed: value > 0.1 || i === this.bare,
      touched: value > 0,
    }));
    const { id, mapping, axes } = this;
    return { id, mapping, axes: [...axes], buttons, connected: true } as unknown as Gamepad;
  }
}

/** The gamepads on the table, and somebody who plays with them. */
function table(...all: (Plastic | null)[]) {
  vi.stubGlobal('navigator', { getGamepads: () => all.map((one) => one?.seen() ?? null) });
  const told: string[] = [];
  const touched = { count: 0 };
  /** Whether the game listens to what is pressed. */
  const game = { listens: true };
  const pads: Pads = new Pads({
    press: (button) => {
      told.push(`press ${button}`);
      if (game.listens) hands.press(button);
    },
    touch: () => {
      touched.count++;
    },
    unknown: (id) => told.push(`unknown ${id}`),
    lost: () => {
      told.push('lost');
      hands.release();
    },
  });
  const hands = new Hands(pads);
  const look = (frames = 1, hasFocus = true): void => {
    for (let i = 0; i < frames; i++) {
      pads.look(hasFocus);
      hands.step(1 / 60);
    }
  };
  const ask = (mine: Partial<PlayerInput> = {}, at = { x: 0, y: 0 }, aims = true) => {
    const intent = { mx: 0, my: 0, ax: 7, ay: 7, buttons: 0, crop: 0, ...mine };
    hands.add(intent, at, aims);
    return intent;
  };
  // Browsers show a gamepad once one of its buttons is pressed.
  const [first] = all.filter((one) => one !== null);
  first.values[16] = 1;
  look();
  first.values[16] = 0;
  look();
  return { all, told, touched, game, pads, hands, look, ask };
}

let pad: Plastic;
beforeEach(() => {
  pad = new Plastic();
});

/** Of the stick that walks or aims, there, and what comes out. */
function walk(x: number, y: number) {
  const { look, ask } = table(pad);
  pad.axes = [x, y, 0, 0];
  look();
  const { mx, my } = ask();
  return { mx, my, speed: Math.hypot(mx, my) };
}

describe('la palanca que anda', () => {
  it('en reposo, aunque no vuelva del todo al centro, no mueve a nadie', () => {
    expect(walk(0.19, 0)).toMatchObject({ mx: 0, my: 0 });
    expect(walk(-0.13, 0.13)).toMatchObject({ mx: 0, my: 0 });
  });

  it('da toda la gama de velocidades, desde casi nada hasta la más alta, y a ella se llega antes del borde', () => {
    const speeds = [0.22, 0.4, 0.6, 0.8, 0.95, 1].map((x) => walk(x, 0).speed);
    expect(speeds[0]).toBeGreaterThan(0);
    expect(speeds[0]).toBeLessThan(6);
    expect(speeds[2]).toBeGreaterThan(speeds[1] + 20);
    expect(speeds[3]).toBeGreaterThan(speeds[2] + 20);
    expect(speeds.slice(4)).toEqual([127, 127]);
  });

  it('en diagonal no corre más que en línea recta, tampoco la que llega a las esquinas', () => {
    const { mx, my, speed } = walk(1, -1);
    expect([mx, my]).toEqual([90, -90]);
    expect(speed).toBeLessThan(128);
  });

  it('va hacia donde se inclina, también por debajo de la velocidad más alta', () => {
    const { mx, my } = walk(0.3, 0.4);
    expect(mx / my).toBeCloseTo(0.75, 1);
  });

  it('deja mandar a las teclas mientras haya una pulsada', () => {
    const { look, ask } = table(pad);
    pad.axes = [1, 0, 0, 0];
    look();
    expect(ask({ mx: 0, my: 127 })).toMatchObject({ mx: 0, my: 127 });
    expect(ask({ mx: -127, my: 0 })).toMatchObject({ mx: -127, my: 0 });
    expect(ask()).toMatchObject({ mx: 127, my: 0 });
  });
});

describe('la palanca que apunta', () => {
  const at = { x: 100, y: -40 };
  const aimed = (ask: ReturnType<typeof table>['ask']) => {
    const { ax, ay } = ask({}, at);
    return { far: Math.hypot(ax - at.x, ay - at.y), angle: Math.atan2(ay - at.y, ax - at.x) };
  };

  it('apunta desde el jugador, y más lejos cuanto más se inclina, hasta donde llega la bomba', () => {
    const { look, ask } = table(pad);
    const fars = [0.35, 0.6, 0.8, 1].map((x) => {
      pad.axes = [0, 0, x, 0];
      look(120);
      const { far, angle } = aimed(ask);
      expect(angle).toBe(0);
      return far;
    });
    expect(fars).toEqual([...fars].toSorted((a, b) => a - b));
    expect(fars[0]).toBeLessThan(45);
    expect(fars[3]).toBe(170);
  });

  it('al soltarla sigue apuntando hacia el mismo lado y casi a la misma distancia', () => {
    const { look, ask } = table(pad);
    pad.axes = [0, 0, 0.6, 0.6];
    look(60);
    const before = aimed(ask);
    // It goes back in a few frames, and a little past the middle.
    for (const way of [0.4, 0.25, 0.05, -0.15, 0.05, 0]) {
      pad.axes = [0, 0, way, way];
      look();
    }
    look(300);
    const after = aimed(ask);
    expect(after.angle).toBeCloseTo(before.angle, 1);
    expect(before.far - after.far).toBeLessThan(25);
  });

  it('mientras nadie ha apuntado, apunta hacia donde anda; después ya no', () => {
    const { look, ask } = table(pad);
    expect(ask({}, at)).toMatchObject({ ax: 7, ay: 7 });
    pad.axes = [0, -1, 0, 0];
    look();
    expect(ask({}, at)).toMatchObject({ ax: 100, ay: -210 });
    pad.axes = [-1, 0, 0, 0];
    look();
    expect(ask({}, at)).toMatchObject({ ax: -70, ay: -40 });
    pad.axes = [0, 0, 0, 1];
    look();
    pad.axes = [1, 0, 0, 0];
    look();
    expect(ask({}, at)).toMatchObject({ ax: 100, ay: 130 });
  });

  it('no quita la mira al ratón si es él quien apunta', () => {
    const { look, ask } = table(pad);
    pad.axes = [0, 0, 1, 0];
    look();
    expect(ask({}, at, false)).toMatchObject({ ax: 7, ay: 7 });
  });
});

describe('los botones', () => {
  const press = (button: PadButton, value = 1): void => void (pad.values[button] = value);

  it('cada uno hace lo suyo, y los que se mantienen siguen mientras están pulsados', () => {
    const does = [
      [Pad.RightTrigger, Btn.Fire, true],
      [Pad.LeftTrigger, Btn.Use, true],
      [Pad.South, Btn.Interact, true],
      [Pad.LeftBumper, Btn.Dash, false],
      [Pad.East, Btn.Dash, false],
      [Pad.North, 0, false],
    ] as const;
    for (const [button, bit, goesOn] of does) {
      pad = new Plastic();
      const { look, ask } = table(pad);
      press(button);
      look();
      const goes = goesOn ? bit : 0;
      expect([ask().buttons, ask().buttons]).toEqual([bit, goes]);
      press(button, 0);
      look();
      expect(ask().buttons).toBe(0);
    }
  });

  it('una pulsación más corta que un tick sale una vez', () => {
    const { look, ask } = table(pad);
    press(Pad.RightTrigger);
    look();
    press(Pad.RightTrigger, 0);
    look();
    expect([ask().buttons, ask().buttons]).toEqual([Btn.Fire, 0]);
  });

  it('un gatillo a medio camino no tiembla: entra más adentro de donde sale', () => {
    const { look, told } = table(pad);
    for (const value of [0.3, 0.42, 0.3, 0.42, 0.2, 0.42, 0.2, 0.3]) {
      press(Pad.RightTrigger, value);
      look();
    }
    expect(told).toEqual(['press 7', 'press 7']);
  });

  it('también cuenta el que el navegador da por pulsado sin decir cuánto', () => {
    const { look, ask } = table(pad);
    pad.bare = Pad.South;
    look();
    expect(ask().buttons).toBe(Btn.Interact);
  });

  it('el que cerró un menú no hace nada en la partida hasta que se vuelve a pulsar', () => {
    const { look, ask, game } = table(pad);
    game.listens = false;
    press(Pad.South);
    look();
    game.listens = true;
    look(10);
    expect(ask().buttons).toBe(0);
    press(Pad.South, 0);
    look();
    press(Pad.South);
    look();
    expect(ask().buttons).toBe(Btn.Interact);
  });

  it('el que estaba pulsado al abrirse un menú tampoco sigue después', () => {
    const { look, ask, hands } = table(pad);
    press(Pad.RightTrigger);
    look();
    hands.release();
    look(5);
    expect(ask().buttons).toBe(0);
  });

  it('el que ya estaba pulsado cuando se ve el mando por primera vez no cuenta', () => {
    press(Pad.RightTrigger);
    const { look, ask, told } = table(pad);
    look();
    expect([told, ask().buttons]).toEqual([[], 0]);
  });
});

describe('qué mando cuenta', () => {
  it('el último que alguien ha tocado, y el otro puede tener una palanca gastada', () => {
    const other = new Plastic('other');
    const { look, ask, pads } = table(null, pad, other);
    pad.values[Pad.South] = 1;
    look();
    expect(pads.id).toBe('one');
    other.axes = [0.3, 0, 0, 0];
    look();
    expect([pads.id, ask().mx]).toEqual(['one', 0]);
    other.axes = [1, 0, 0, 0];
    look();
    expect([pads.id, ask().mx]).toEqual(['other', 127]);
    // What the first one had down stays with it.
    expect(ask().buttons).toBe(0);
    // Still to one side, it does not take the place of the first again and again.
    pad.values[Pad.South] = 0;
    look();
    pad.values[Pad.South] = 1;
    look(3);
    expect([pads.id, ask().mx]).toEqual(['one', 0]);
  });

  it('si se desconecta el que se usa, el jugador se para y se dice una vez; si es otro, nada', () => {
    const other = new Plastic('other');
    const { all, look, ask, told, pads } = table(pad, other);
    pad.values[Pad.RightTrigger] = 1;
    pad.axes = [1, 0, 0, 0];
    look();
    all[1] = null;
    look();
    expect([told, ask().mx]).toEqual([['press 7'], 127]);
    all[0] = null;
    look(3);
    expect(told).toEqual(['press 7', 'lost']);
    expect([pads.id, ask()]).toMatchObject(['', { mx: 0, buttons: 0 }]);
    // Plugged in again by whoever had it in their hands, they have to let go of the trigger first.
    all[0] = pad;
    look();
    expect(ask()).toMatchObject({ mx: 127, buttons: 0 });
    pad.values[Pad.RightTrigger] = 0;
    look();
    pad.values[Pad.RightTrigger] = 1;
    look();
    expect(ask()).toMatchObject({ mx: 127, buttons: Btn.Fire });
  });

  it('con la ventana sin el foco no se mueve nadie, y lo pulsado entonces no cuenta al volver', () => {
    const other = new Plastic('other');
    const { look, ask, told, pads } = table(pad, other);
    pad.axes = [0.7, 0.7, 0.7, 0.7];
    look(1, false);
    expect(Object.values(pads.sticks)).toEqual([0, 0, 0, 0]);
    pad.axes = [1, 0, 1, 0];
    pad.values[Pad.LeftTrigger] = 1;
    look();
    expect(ask()).toMatchObject({ mx: 127, buttons: Btn.Use });
    // Nor does somebody take another one meanwhile.
    other.axes = [1, 0, 0, 0];
    look(1, false);
    expect(pads.id).toBe('one');
    told.length = 0;
    pad.values[Pad.RightTrigger] = 1;
    look(2, false);
    expect(ask()).toMatchObject({ mx: 0, buttons: 0 });
    look(2);
    expect(ask()).toMatchObject({ mx: 127, buttons: 0 });
    expect(told).toEqual([]);
  });

  it('uno que el navegador no conoce no hace nada, y se dice una sola vez', () => {
    pad = new Plastic('weird', '');
    pad.axes = [-1, Number.NaN];
    const { look, ask, told, pads } = table(pad);
    look();
    for (const value of [1, 0, 1]) {
      pad.values[0] = value;
      look();
    }
    expect(told).toEqual(['unknown weird']);
    expect([pads.id, ask()]).toMatchObject(['', { mx: 0, buttons: 0 }]);
  });

  it('un eje que no es un número es una palanca en reposo', () => {
    const { look, ask } = table(pad);
    pad.values[Pad.North] = 1;
    for (const axes of [
      [Number.NaN, 3],
      [-3, 0],
    ]) {
      pad.axes = axes;
      look();
      expect(ask()).toMatchObject({ mx: 0, my: 0 });
    }
  });

  it('dice cuándo lo usa alguien, y si queda alguno', () => {
    const { all, look, pads, touched } = table(pad);
    const before = touched.count;
    look(3);
    expect(touched.count).toBe(before);
    pad.axes = [1, 0, 0, 0];
    look(3);
    expect(touched.count).toBe(before + 1);
    pad.values[Pad.North] = 1;
    look(3);
    expect(touched.count).toBe(before + 2);
    expect(pads.look(true)).toBe(true);
    all[0] = null;
    expect(pads.look(true)).toBe(false);
  });
});
