import { Btn, World, decodeSnapshot, encodeSnapshot, type PlayerInput, type Snapshot } from '@ce/shared';
import { Tutor, Watch, type Asked } from '../src/guide/tutor.ts';
import type { LessonName } from '../src/guide/names.ts';

/** Somebody in their first game who knows nothing: they do what the beast asks for, as it says it, and nothing else. */
export class Follower {
  readonly learnt: LessonName[] = [];
  /** Each thing that was said, once for each time that it came. */
  readonly said: string[] = [];
  readonly tutor: Tutor;
  asked: Asked | null = null;
  private readonly watch = new Watch();
  private crop = 0;
  private seq = 0;
  private readonly id: number;

  constructor(id: number, known: Set<LessonName> = new Set()) {
    this.id = id;
    this.tutor = new Tutor(known);
    this.tutor.onLearn = (name) => void this.learnt.push(name);
  }

  input(w: World, s: Snapshot): PlayerInput {
    const me = s.players.find(({ id }) => id === this.id)!,
      { x, y } = w.players.get(this.id)!.mover;
    this.asked = this.tutor.see(
      { s, me, x, y, crop: this.crop, seeds: w.seeds, barn: w.shell().barn, covered: false, waits: false },
      this.watch.see(me.deed, me.deedAge),
    );
    const input: PlayerInput = { seq: ++this.seq, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: this.crop };
    if (!this.asked) return input;
    const { at, press, text, lesson } = this.asked;
    if (this.said.at(-1) !== text) this.said.push(text);
    Object.assign(input, { ax: Math.round(at.x), ay: Math.round(at.y) });
    const [dx, dy] = [at.x - x, at.y - y],
      far = Math.hypot(dx, dy);
    if (typeof press === 'number') this.crop = input.crop = w.seeds[press];
    if (far > lesson.reach) Object.assign(input, { mx: Math.round((dx / far) * 90), my: Math.round((dy / far) * 90) });
    else if (press === 'interact') input.buttons = Btn.Interact;
    else if (press === 'use') input.buttons = Btn.Use;
    else if (press === 'fire') input.buttons = Btn.Fire;
    return input;
  }
}

/** What each of them is sent after a tick. */
export const seenBy = (w: World): Snapshot => decodeSnapshot(encodeSnapshot(w));
