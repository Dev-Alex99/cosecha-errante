declare module 'subset-font' {
  interface Cuts {
    targetFormat: 'woff2';
    noHinting?: boolean;
    keepAllGlyphs?: boolean;
    keepFeatures?: readonly string[];
  }
  /** `text`: what the font has to be able to write, or nothing with `keepAllGlyphs`. */
  export default function subsetFont(font: Uint8Array, text: string | null, cuts: Cuts): Promise<Buffer>;
}
