/** A village in which this browser has played, as it was then. The server keeps it: here there is only what opens it. */
export interface KnownVillage {
  code: string;
  /** The one this player had there, whose upgrades are theirs. */
  seat: number;
  /** That of the last time, which opens that seat while it still waits for them. */
  token: string;
  /** When, as `Date.now()` says it. */
  at: number;
  /** Finished, of all its buildings. */
  levels: number;
  /** In which part the journey that waits there goes on, from 1. Null if none does. */
  next: number | null;
}

const KEY = 'ce:villages';
/** Far more than anybody has: it is only so that the list has an end. */
const MOST = 50;

/** What the browser keeps, which may be nothing: then it is as if it had never been written. */
export function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
/** Whether it could. */
export function store(key: string, text: string): boolean {
  try {
    localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

const isKnown = (raw: unknown): raw is KnownVillage => {
  const { code, seat, token, at, levels, next } = (raw ?? {}) as Record<string, unknown>;
  return (
    typeof code === 'string' &&
    typeof token === 'string' &&
    [seat, at, levels].every((n) => typeof n === 'number') &&
    (next === null || typeof next === 'number')
  );
};

/** The last one goes first. */
export function knownVillages(): KnownVillage[] {
  try {
    const raw: unknown = JSON.parse(stored(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter(isKnown) : [];
  } catch {
    return [];
  }
}
export function rememberVillage(village: KnownVillage): void {
  keep([village, ...others(village.code)].slice(0, MOST));
}
/**
 * Only when somebody asks for it. That a server does not find it is not enough: it may have lost its disk for a while, and the
 * code could be nowhere else.
 */
export const forgetVillage = (code: string): void => keep(others(code));

const others = (code: string): KnownVillage[] => knownVillages().filter((one) => one.code !== code);
/** If the browser does not keep it, the code still opens the village. */
const keep = (all: KnownVillage[]): void => void store(KEY, JSON.stringify(all));

/** Without what people put between the letters. */
export const plainCode = (text: string): string => text.toUpperCase().replace(/[\s-]/g, '');
/** In two halves, as it is read aloud. */
export const spelled = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;

const DAY_MS = 24 * 3600 * 1000;
/** What tells one from another in the menu. */
export function describeVillage({ at, levels, next }: KnownVillage, now = Date.now()): string {
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY_MS);
  const when = new Intl.RelativeTimeFormat('es', { numeric: 'auto' }).format(days, 'day');
  return [
    next === null ? 'viaje nuevo' : `sigue en la etapa ${next}`,
    `${levels} ${levels === 1 ? 'obra' : 'obras'}`,
    when,
  ].join(' · ');
}
