import { $ } from './page.ts';

/** Seconds from when the new land starts to come out of the dark until most of it is there. */
export const READ = 0.45;
/** Ms from when it gets dark, without anybody who says it better. */
const USUAL = 1000;

/** Ms from the title to what is under it. */
const AFTER = 300;

let isOn = false,
  /** Ms until what is under the dark of the night that is not played can be read. */
  left = 0;

/** Everybody falls asleep, or not any more: what is dark by then still is, until they open their eyes. */
export function shutEyes(yes: boolean): void {
  isOn = yes;
  $('#asleep').classList.toggle('on', yes);
  if (yes) left = USUAL;
}
export const isAsleep = (): boolean => isOn;

/** Said while they open them: see render/eye.ts. */
export const sleepFor = (ms: number): void => void (left = ms);

/** How long what is said now has to wait to be read. */
export const asleepFor = (): number =>
  left > 0 && $('#asleep').checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? left : 0;

/** What goes under the title comes after it, when the land fills the screen. How long it waits, in ms. */
export function waitFor(el: HTMLElement): number {
  const late = asleepFor();
  el.classList.toggle('late', late > 0);
  if (late === 0) return 0;
  el.style.setProperty('--late', `${Math.round(late + AFTER)}ms`);
  return late + AFTER;
}
