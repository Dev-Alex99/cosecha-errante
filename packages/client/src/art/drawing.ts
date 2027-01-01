// What a file of drawings/ says. `pnpm arte` reads it and packs it: the game only gets the result (packed/).

/**
 * The drawings travel in packs, in the order in which they are needed. The page waits for the first one. For the rest,
 * coming.ts says when each one is asked for, and whoever has not arrived is seen meanwhile as a plain shape of its size.
 * One more, for a boss, is its name here, its line in `Packed` (packs.ts) and the one of that boss in coming.ts.
 */
export const PACKS = [
  // What can be seen in the menu and in the first seconds: whoever plays, the farm, their shots and the nest of the day.
  'start',
  // Whoever comes out of a nest: it can be broken as soon as one gets there. And what is not seen until something is
  // ripe: the pumpkins that are thrown and the dust of a beast that has eaten a chilli. And what happens because
  // of the former: the nest that bursts, whoever takes a blow, falls and gets up again, and the plants that are eaten.
  'day',
  // The plants that are about to wake up. The first one can be after 37 s, and until then nobody misses them.
  'waking',
  // The plants that wake up. The first one can do it after 43 s.
  'awakened',
  // Whoever does not come until the second night.
  'night',
  // The onion, whole: its plant, its weapon and what wakes up. Only whoever carries it asks for it.
  'onion',
  // Where the journey ends, minutes later.
  'pass',
  // Whoever comes the last night.
  'boss',
  // What changes in her fight, and what she is without her gown.
  'turns',
  'freed',
  // The same, in the volcano: with its crust, and once that has fallen.
  'ember',
  'molten',
  // And in the frozen lands: with all its ice, as a blizzard and with nothing left but its hunger.
  'hunger',
  'blizzard',
  'famine',
  // The one that comes back at the end of the journey, in the order in which each thing is seen.
  'return',
  'feast',
  'revenge',
  'fury',
  'farewell',
  // Where the beast rests the day after.
  'village',
  // What the upgrades of its workshop make different. Only once it stands.
  'crafts',
  // What whoever goes as somebody of its inn carries, and what they do. Only once it stands, too.
  'guests',
  // The scene that opens the game: the hill that gets up, and the lands that it goes through.
  'entrance',
  'vistas',
] as const;
/** All but the first one, without which there is no menu. */
export type LaterPack = Exclude<(typeof PACKS)[number], 'start'>;
/** One for each biome. It is asked for when the beast gets there, and until it arrives the land before it goes on. */
export const BIOME_PACKS = ['forest', 'volcano', 'ice'] as const;
export type BiomePack = (typeof BIOME_PACKS)[number];
export type PackName = (typeof PACKS)[number] | BiomePack;

/** A frame as pixels, by rows. The brush of sketch.ts makes them. */
export interface Painted {
  readonly width: number;
  readonly height: number;
  /** Its colour, or null where there is nothing. */
  readonly pixels: readonly (string | null)[];
}

/**
 * One or several frames, in order:
 * - Text, one letter for each pixel and a dot where there is nothing. Frames side by side are separated by spaces, and an
 *   empty line starts another row of frames.
 * - A PNG sheet of the same folder, cut in frames from left to right and from top to bottom.
 * - What the brush of sketch.ts paints.
 * - A list of any of them, to repeat a frame without drawing it again.
 */
export type Layer = string | { readonly png: string; readonly frames: number } | Painted | readonly Layer[];

/** From the ground up. Each one has as many frames as the clip, or one that lasts for all of it. */
export const LAYERS = ['ground', 'legs', 'body', 'team', 'mark', 'glow'] as const;
export type LayerName = (typeof LAYERS)[number];

export interface ClipDrawing {
  /**
   * Instead of that of its entity: for what cannot happen until something that comes later is there. Only for what happens
   * once, which is not missed meanwhile: of whatever repeats, its outline would be seen.
   */
  readonly pack?: LaterPack;
  /** What each frame lasts, in ticks of the simulation (33.3 ms). A single number if all last the same. */
  readonly ticks: number | readonly number[];
  readonly loop?: true;
  /** It ends, but it is all that is seen of it for a while: until its pack arrives, its outline is seen too. */
  readonly stays?: true;
  /** The frame, from 0, that starts exactly when the blow lands. */
  readonly impact?: number;
  /** False for what has no contour, such as a spark. */
  readonly outline?: false;
  /** Stuck to the ground: the shadow, roots, cracks. The night darkens it, and it stays there if the body flies. */
  readonly ground?: Layer;
  /** Under the body, for whoever walks while the rest does something else. They bring their own contour. */
  readonly legs?: Layer;
  readonly body?: Layer;
  /** In greys, from white: it takes the colour of the player. */
  readonly team?: Layer;
  /** Where the shape of each player goes. Only its place counts. */
  readonly mark?: Layer;
  /** What shines in the dark, such as the eyes. The night does not touch it. */
  readonly glow?: Layer;
}

/** Everything that is drawn of an entity. The name of its file is the first half of the name of its clips. */
export interface EntityDrawing {
  readonly pack: PackName;
  /** Until the one that stays arrives. `pnpm arte faltan` says so, and its colours may be out of the palette. */
  readonly provisional?: true;
  /** Of every frame, in pixels of the world. Empty borders cost nothing: they are not packed. */
  readonly size: { readonly width: number; readonly height: number };
  /** The point where it stands, counted in pixels from the left and from the top of the frame. */
  readonly feet: { readonly x: number; readonly y: number };
  /** The colour of each letter, from palette.ts. Only for what is written as text. */
  readonly palette?: Readonly<Record<string, string>>;
  /** Colour of the contour of one pixel that goes around the body. Without it, the drawing brings its own. */
  readonly outline?: string;
  readonly clips: Readonly<Record<string, ClipDrawing>>;
}
