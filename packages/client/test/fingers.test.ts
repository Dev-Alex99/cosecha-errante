import { beforeEach, describe, expect, it } from 'vitest';
import { Btn } from '@ce/shared';
import { Fingers, type Field, type Weapon } from '../src/touch/fingers.ts';

const AT = { x: 100, y: 50 };

/** A screen with fingers on it, and a game where things happen. */
function screen() {
  const world: { enemy: { x: number; y: number } | null; lands: boolean; asked: Weapon[]; refused: number } = {
    enemy: null,
    lands: false,
    asked: [],
    refused: 0,
  };
  const field: Field = {
    nearest: (weapon) => {
      world.asked.push(weapon);
      return world.enemy;
    },
    lands: () => world.lands,
    refuse: () => {
      world.refused++;
    },
  };
  const fingers = new Fingers(field);
  /** What a tick hears. The mouse was pointing at (7, 7). */
  const tick = (mine: { mx?: number; my?: number; buttons?: number } = {}) => {
    const intent = { mx: 0, my: 0, ax: 7, ay: 7, buttons: 0, crop: 0, ...mine };
    fingers.add(intent, AT);
    return intent;
  };
  return { world, fingers, tick };
}

let s: ReturnType<typeof screen>;
beforeEach(() => {
  s = screen();
});

describe('the finger that walks', () => {
  it('walks from where it lands, and faster the farther it goes', () => {
    s.fingers.down(1, 'walk', 200, 300);
    expect(s.tick()).toMatchObject({ mx: 0, my: 0 });
    // A hand that rests trembles.
    s.fingers.move(1, 205, 300);
    expect(s.tick()).toMatchObject({ mx: 0, my: 0 });
    s.fingers.move(1, 226, 300);
    const { mx } = s.tick();
    expect(mx).toBeGreaterThan(40);
    expect(mx).toBeLessThan(90);
    s.fingers.move(1, 200, 256);
    expect(s.tick()).toMatchObject({ mx: 0, my: -127 });
    s.fingers.up(1);
    expect(s.tick()).toMatchObject({ mx: 0, my: 0 });
  });

  it('turns back at once, however far it has gone', () => {
    s.fingers.down(1, 'walk', 100, 300);
    s.fingers.move(1, 300, 300);
    expect(s.tick().mx).toBe(127);
    s.fingers.move(1, 212, 300);
    expect(s.tick().mx).toBe(-127);
    s.fingers.up(1);
    s.fingers.down(2, 'walk', 100, 100);
    s.fingers.move(2, 100, 300);
    expect(s.tick().my).toBe(127);
    s.fingers.move(2, 100, 212);
    expect(s.tick().my).toBe(-127);
  });

  it('leaves the keys alone when there are some down', () => {
    s.fingers.down(1, 'walk', 100, 300);
    s.fingers.move(1, 200, 300);
    expect(s.tick({ my: -127 })).toMatchObject({ mx: 0, my: -127 });
    expect(s.tick({ mx: -127 })).toMatchObject({ mx: -127, my: 0 });
  });
});

describe('the sling', () => {
  it('a touch goes to the nearest enemy, also one shorter than a tick', () => {
    s.world.enemy = { x: 100, y: 90 };
    s.fingers.down(1, 'fire', 700, 300);
    s.fingers.up(1);
    expect(s.tick()).toMatchObject({ buttons: Btn.Fire, ax: 100, ay: 90 });
    expect(s.tick().buttons).toBe(0);
  });

  it('a finger that stays fires all the time at the same place: it does not follow whoever was there', () => {
    s.world.enemy = { x: 100, y: 90 };
    s.fingers.down(1, 'fire', 700, 300);
    s.tick();
    s.world.enemy = { x: 300, y: 50 };
    expect(s.tick()).toMatchObject({ buttons: Btn.Fire, ax: 100, ay: 90 });
    expect(s.world.asked).toEqual(['fire']);
    s.fingers.up(1);
    expect(s.tick().buttons).toBe(0);
  });

  it('with nobody near, it goes where it aimed last', () => {
    s.fingers.down(1, 'fire', 700, 300);
    s.fingers.move(1, 700, 200);
    s.tick();
    s.fingers.up(1);
    s.tick();
    s.fingers.down(2, 'fire', 700, 300);
    const { ax, ay } = s.tick();
    expect(ax).toBe(AT.x);
    expect(ay).toBeLessThan(AT.y);
  });

  it('whoever drags aims by themselves, and the nearest enemy no longer matters', () => {
    s.world.enemy = { x: 100, y: 90 };
    s.fingers.down(1, 'fire', 700, 300);
    s.fingers.move(1, 600, 300);
    const { ax, ay, buttons } = s.tick();
    expect(buttons).toBe(Btn.Fire);
    expect(ax).toBeLessThan(AT.x);
    expect(ay).toBe(AT.y);
    expect(s.world.asked).toEqual([]);
  });

  it('a hand that trembles is not aiming', () => {
    s.world.enemy = { x: 100, y: 90 };
    s.fingers.down(1, 'fire', 700, 300);
    s.fingers.move(1, 694, 300);
    expect(s.tick()).toMatchObject({ buttons: Btn.Fire, ax: 100, ay: 90 });
  });

  it('fires also when the finger goes, comes back and leaves before a tick', () => {
    s.fingers.down(1, 'fire', 700, 300);
    s.fingers.move(1, 600, 300);
    s.fingers.move(1, 699, 300);
    s.fingers.up(1);
    expect(s.tick().buttons).toBe(Btn.Fire);
  });

  it('with the enemy on top of the farmer it goes where it aimed last', () => {
    s.world.enemy = { ...AT };
    s.fingers.down(1, 'fire', 700, 300);
    expect(s.tick()).toMatchObject({ buttons: Btn.Fire, ax: AT.x + 170, ay: AT.y });
  });
});

describe('the crop in the hand', () => {
  it('is not spent until it is known whether it is a touch or somebody who aims', () => {
    s.world.enemy = { x: 130, y: 50 };
    s.fingers.down(1, 'use', 700, 300);
    expect(s.tick().buttons).toBe(0);
    s.fingers.up(1);
    expect(s.tick()).toMatchObject({ buttons: Btn.Use, ax: 130, ay: 50 });
    expect(s.tick().buttons).toBe(0);
  });

  it('with nobody within reach a touch throws nothing and says so, once', () => {
    for (const lands of [false, true]) {
      s = screen();
      s.world.lands = lands;
      s.fingers.down(1, 'use', 700, 300);
      expect([s.tick().buttons, s.world.refused]).toEqual([0, 0]);
      s.fingers.up(1);
      expect([s.tick().buttons, s.tick().buttons, s.world.refused]).toEqual([0, 0, 1]);
      // Whoever drags knows where they want it.
      s.fingers.down(2, 'use', 700, 300);
      s.fingers.move(2, 650, 300);
      s.fingers.up(2);
      expect([s.tick().buttons, s.world.refused]).toEqual([Btn.Use, 1]);
    }
  });

  it('with the enemy on top of the farmer it is thrown', () => {
    s.world.enemy = { ...AT };
    s.fingers.down(1, 'use', 700, 300);
    s.fingers.up(1);
    expect([s.tick().buttons, s.world.refused]).toEqual([Btn.Use, 0]);
  });

  it('goes on while it is dragged, and stops when the finger leaves', () => {
    s.fingers.down(1, 'use', 700, 300);
    s.fingers.move(1, 650, 300);
    expect([s.tick().buttons, s.tick().buttons]).toEqual([Btn.Use, Btn.Use]);
    s.fingers.up(1);
    expect(s.tick().buttons).toBe(0);
  });

  it('a drag shorter than a tick is not lost', () => {
    s.fingers.down(1, 'use', 700, 300);
    s.fingers.move(1, 650, 300);
    s.fingers.up(1);
    expect([s.tick().buttons, s.tick().buttons]).toEqual([Btn.Use, 0]);
  });

  it('what is thrown goes out when the finger leaves, as far as it was dragged', () => {
    s.world.lands = true;
    const thrown = (by: number): number => {
      s.fingers.down(1, 'use', 700, 300);
      s.fingers.move(1, 700 + by, 300);
      const waits = s.tick();
      expect(waits.buttons).toBe(0);
      s.fingers.up(1);
      const goes = s.tick();
      expect(goes.buttons).toBe(Btn.Use);
      // It falls where it was seen to.
      expect(goes.ax).toBe(waits.ax);
      return goes.ax - AT.x;
    };
    expect(thrown(20)).toBeLessThan(60);
    expect(thrown(80)).toBe(170);
    expect(thrown(200)).toBe(170);
  });

  it('whoever brings the finger back keeps what they were going to throw', () => {
    s.world.lands = true;
    s.fingers.down(1, 'use', 700, 300);
    s.fingers.move(1, 620, 300);
    expect(s.fingers.aims).toBe(true);
    s.fingers.move(1, 698, 300);
    expect(s.fingers.aims).toBe(false);
    s.fingers.up(1);
    expect(s.tick().buttons).toBe(0);
  });
});

describe('several fingers', () => {
  it('three at once do each one its own thing', () => {
    s.fingers.down(1, 'walk', 100, 300);
    s.fingers.down(2, 'fire', 700, 300);
    s.fingers.down(3, 'interact', 740, 200);
    s.fingers.move(1, 200, 300);
    s.fingers.move(2, 700, 200);
    expect(s.tick()).toMatchObject({ mx: 127, my: 0, ax: AT.x, buttons: Btn.Fire | Btn.Interact });
    s.fingers.up(2);
    expect(s.tick()).toMatchObject({ mx: 127, buttons: Btn.Interact });
  });

  it('a second one where there is already one does nothing, not even when it leaves', () => {
    expect(s.fingers.down(1, 'walk', 100, 300)).toBe(true);
    s.fingers.move(1, 200, 300);
    expect(s.fingers.down(2, 'walk', 50, 300)).toBe(false);
    s.fingers.move(2, 0, 300);
    s.fingers.up(2);
    expect(s.tick().mx).toBe(127);
  });

  it('dodging is once for each touch, and doing something goes on while the finger is there', () => {
    s.fingers.down(1, 'dash', 650, 240);
    s.fingers.down(2, 'interact', 740, 200);
    expect(s.tick().buttons).toBe(Btn.Dash | Btn.Interact);
    expect(s.tick().buttons).toBe(Btn.Interact);
  });

  it('a touch shorter than a tick does something too, once', () => {
    s.fingers.down(1, 'interact', 740, 200);
    s.fingers.up(1);
    expect([s.tick().buttons, s.tick().buttons]).toEqual([Btn.Interact, 0]);
  });

  it('two touches are two, also when no tick has seen the finger up between them', () => {
    s.fingers.down(1, 'interact', 740, 200);
    s.tick();
    s.fingers.up(1);
    s.fingers.down(2, 'interact', 740, 200);
    expect([s.tick().buttons, s.tick().buttons, s.tick().buttons]).toEqual([0, Btn.Interact, Btn.Interact]);
    s.fingers.up(2);
    s.fingers.down(3, 'interact', 740, 200);
    s.fingers.up(3);
    expect([s.tick().buttons, s.tick().buttons, s.tick().buttons]).toEqual([0, Btn.Interact, 0]);
  });

  it('only whoever has a weapon under the finger aims: the others slide, and nobody is looked for', () => {
    s.fingers.down(1, 'dash', 650, 240);
    s.fingers.down(2, 'interact', 740, 200);
    s.fingers.move(1, 650, 140);
    s.fingers.move(2, 740, 100);
    expect(s.fingers.aims).toBe(false);
    expect(s.tick()).toMatchObject({ ax: AT.x + 170, ay: AT.y });
    s.fingers.up(1);
    s.fingers.up(2);
    expect(s.tick().buttons).toBe(0);
    expect(s.world.asked).toEqual([]);
    // And the sling goes on where it was.
    s.fingers.down(3, 'fire', 700, 300);
    expect(s.tick()).toMatchObject({ ax: AT.x + 170, ay: AT.y });
  });

  it('a throw decides where it falls even with the sling firing somewhere else', () => {
    s.world.lands = true;
    s.fingers.down(1, 'use', 640, 320);
    s.fingers.move(1, 640, 240);
    s.fingers.down(2, 'fire', 740, 320);
    s.world.enemy = { x: 300, y: 50 };
    expect(s.tick()).toMatchObject({ ax: 300, ay: 50, buttons: Btn.Fire });
    s.fingers.up(1);
    expect(s.tick()).toMatchObject({ ax: AT.x, ay: AT.y - 170, buttons: Btn.Fire | Btn.Use });
  });
});

describe('where the farmer looks with no weapon under a finger', () => {
  const walk = (dx: number, dy: number) => {
    s.fingers.up(1);
    s.fingers.down(1, 'walk', 100, 300);
    s.fingers.move(1, 100 + dx, 300 + dy);
  };
  const looks = () => {
    const { ax, ay } = s.tick();
    return [ax - AT.x, ay - AT.y];
  };

  it('until somebody aims, where they walk, and there when they stop', () => {
    expect(looks()).toEqual([170, 0]);
    walk(-60, 0);
    expect(looks()).toEqual([-170, 0]);
    walk(0, 60);
    expect(looks()).toEqual([0, 170]);
    s.fingers.up(1);
    expect(looks()).toEqual([0, 170]);
    // A hand that rests trembles.
    walk(5, 0);
    expect(looks()).toEqual([0, 170]);
  });

  it('a stone with nobody there goes where they walk, and is not aiming', () => {
    walk(0, -60);
    s.fingers.down(2, 'fire', 700, 300);
    expect(looks()).toEqual([0, -170]);
    // That finger goes on where it began.
    walk(-60, 0);
    expect(looks()).toEqual([0, -170]);
    s.fingers.up(2);
    expect(looks()).toEqual([-170, 0]);
  });

  it('afterwards, where they aimed last: the camera looks there too, and would come and go with each shot', () => {
    for (const aim of [() => s.fingers.move(2, 700, 200), () => void (s.world.enemy = { x: AT.x, y: 10 })]) {
      s = screen();
      s.fingers.down(2, 'fire', 700, 300);
      aim();
      const shot = looks();
      expect(shot[0]).toBe(0);
      expect(shot[1]).toBeLessThan(0);
      s.fingers.up(2);
      walk(-60, 0);
      expect(looks()).toEqual(shot);
    }
  });

  it('whoever had something else in their hands goes on looking where they did', () => {
    s.fingers.down(2, 'fire', 700, 300);
    s.fingers.move(2, 700, 200);
    s.fingers.up(2);
    s.fingers.face(Math.PI / 2);
    s.fingers.release();
    expect(looks()).toEqual([0, 170]);
    walk(-60, 0);
    expect(looks()).toEqual([-170, 0]);
  });
});

describe('a finger that does not leave by itself', () => {
  it('one that the browser takes throws nothing', () => {
    s.world.lands = true;
    s.fingers.down(1, 'use', 700, 300);
    s.fingers.move(1, 600, 300);
    s.fingers.cancel(1);
    expect(s.tick().buttons).toBe(0);
    // And there is room for the next one.
    expect(s.fingers.down(2, 'use', 700, 300)).toBe(true);
  });

  it('after a call, or in a menu, nothing goes on by itself, and what was still down does nothing', () => {
    s.fingers.down(1, 'walk', 100, 300);
    s.fingers.move(1, 200, 300);
    s.fingers.down(2, 'dash', 650, 240);
    s.fingers.down(3, 'use', 700, 300);
    s.fingers.up(3);
    s.fingers.release();
    expect(s.tick()).toMatchObject({ mx: 0, my: 0, buttons: 0 });
    s.fingers.move(1, 300, 300);
    s.fingers.up(1);
    expect(s.tick()).toMatchObject({ mx: 0, my: 0, buttons: 0 });
  });
});
