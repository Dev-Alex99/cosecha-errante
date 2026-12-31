export interface Seat {
  code: string;
  token: string;
}

/** Of this tab only: another tab is another player. It survives a reload, which is what it is for. */
const SEAT_KEY = 'ce:seat',
  LEFT_KEY = 'ce:left';

export function savedSeat(): Seat | null {
  const [code, token] = (sessionStorage.getItem(SEAT_KEY) ?? '').split(' ');
  return token ? { code, token } : null;
}
export function keepSeat({ code, token }: Seat): void {
  sessionStorage.setItem(SEAT_KEY, `${code} ${token}`);
}
/** Nobody goes back to it by themselves, but whoever comes in there again finds what they left: see `keyTo`. */
export function forgetSeat(): void {
  const seat = sessionStorage.getItem(SEAT_KEY);
  if (seat) sessionStorage.setItem(LEFT_KEY, seat);
  sessionStorage.removeItem(SEAT_KEY);
}
/** The key of the last seat that this tab left, if it was in that room. */
export function keyTo(room: string): string | undefined {
  const [code, token] = (sessionStorage.getItem(LEFT_KEY) ?? '').split(' ');
  return code === room ? token : undefined;
}
