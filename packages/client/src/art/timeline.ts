/** When each frame of a clip is seen. Everything in ticks of the simulation, with decimals. */
export interface Timeline {
  /** When each one ends, counted from the start. */
  readonly ends: readonly number[];
  readonly loop: boolean;
  /** From the start until the blow lands. 0 if there is none. */
  readonly blow: number;
}

export function timelineOf(clip: { ticks: readonly number[]; loop: boolean; impact: number | null }): Timeline {
  let end = 0;
  const ends = clip.ticks.map((ticks) => (end += ticks));
  return { ends, loop: clip.loop, blow: clip.impact ? ends[clip.impact - 1] : 0 };
}

export const lengthOf = ({ ends }: Timeline): number => ends[ends.length - 1];

/** Before the start, the first one. After the end, the last one, unless it starts again. */
export function frameAt(timeline: Timeline, ticks: number): number {
  const { ends, loop } = timeline;
  const t = loop ? ticks % lengthOf(timeline) : ticks;
  let i = 0;
  while (i < ends.length - 1 && t >= ends[i]) i++;
  return i;
}
