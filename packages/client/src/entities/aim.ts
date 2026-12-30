/** Where somebody aims, or something goes, as the cards read it: from 0 to 255. */
export const aimByte = (aim: number): number => Math.round(((aim + Math.PI) / (Math.PI * 2)) * 255) & 255;

/** And back. */
export const aimOf = (byte: number): number => (byte / 255) * Math.PI * 2 - Math.PI;
