import { Leg } from '@ce/shared';
import type { Route } from './growth/limbs.ts';

/** What the bar of the journey measures, by its class in style.css. */
export const ROUTES: Readonly<Record<Route, string>> = {
  road: 'Travesía',
  pass: 'Hasta la última noche',
  last: 'Hasta el amanecer',
  stop: 'Hasta el anochecer',
  won: 'Travesía terminada',
};
export const ROUTE_NAMES = Object.keys(ROUTES) as Route[];
export const ROUTE_OF: Readonly<Record<Leg, Route>> = {
  [Leg.Road]: 'road',
  [Leg.Pass]: 'pass',
  [Leg.LastNight]: 'last',
  [Leg.Return]: 'last',
  [Leg.Descent]: 'stop',
  [Leg.Village]: 'stop',
};
