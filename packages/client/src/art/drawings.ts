// The few pictures that nobody animates: marks and digits, one letter for each pixel.

export const PAL: Record<string, string> = { k: '#2a1b2d', w: '#fff4dc' };
/** They are told apart with any colour blindness: docs/ARTE.md. */
export const PLAYER_COLORS = ['#86c8ff', '#f6c85a', '#ffffff', '#2f4fa8'] as const;

export interface Drawing {
  rows: string[];
  outline?: boolean;
}

export const DRAWINGS = {
  arrow: { outline: false, rows: ['w....', 'www..', 'wwwww', 'www..', 'w....'] },
} satisfies Record<string, Drawing>;

export const DIGITS = [
  '111101101101111',
  '010110010010111',
  '111001111100111',
  '111001011001111',
  '101101111001001',
  '111100111001111',
  '111100111101111',
  '111001010010010',
  '111101111101111',
  '111101111001111',
];
