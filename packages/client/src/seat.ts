export interface Seat {
  code: string;
  token: string;
}

/** Of this tab only: another tab is another player. It survives a reload, which is what it is for. */
const SEAT_KEY = 'ce:seat';

export function savedSeat(): Seat | null {
  const [code, token] = (sessionStorage.getItem(SEAT_KEY) ?? '').split(' ');
  return token ? { code, token } : null;
}
export function keepSeat({ code, token }: Seat): void {
  sessionStorage.setItem(SEAT_KEY, `${code} ${token}`);
}
export function forgetSeat(): void {
  sessionStorage.removeItem(SEAT_KEY);
}
