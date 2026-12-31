// How a building goes from one level to the next: in pieces, only where the two drawings are different.

/** Of each piece. The first one starts that far to the left of the foot of the building, and that far over it. */
export const PIECE = { width: 14, height: 11, left: 70, up: 132 } as const;

/** One map for each level of the granary, from the ruin on: a # for each piece that changes. A test looks at the drawings. */
export const GRANARY_RAISED = [
  [
    '...........',
    '...........',
    '...........',
    '...####....',
    '...####....',
    '..######...',
    '..######...',
    '..######...',
    '..######...',
    '..######...',
    '..########.',
    '..#########',
    '..#.#######',
    '....##.....',
  ],
  [
    '...........',
    '...........',
    '...........',
    '....#......',
    '...##......',
    '...##..###.',
    '...##..####',
    '....##.###.',
    '..####.####',
    '..##...###.',
    '..##...####',
    '..##...####',
    '..##...####',
    '...........',
  ],
  [
    '...........',
    '....##.....',
    '....##.....',
    '....##..#..',
    '...#######.',
    '...#######.',
    '...#.######',
    '..##..####.',
    '...########',
    '...#######.',
    '.##########',
    '.#########.',
    '.###..####.',
    '...........',
  ],
] as const satisfies readonly (readonly string[])[];

/** The same of the lookout. */
export const LOOKOUT_RAISED = [
  [
    '....###....',
    '....###....',
    '....##.....',
    '....##.....',
    '...#####...',
    '...#####...',
    '...####....',
    '...####....',
    '....##.....',
    '...###.....',
    '...####....',
    '...####....',
    '...#####...',
    '.....##....',
  ],
] as const satisfies readonly (readonly string[])[];

/** And of the workshop. */
export const WORKSHOP_RAISED = [
  [
    '...........',
    '.......##..',
    '.......##..',
    '......##...',
    '......##...',
    '......##...',
    '......##...',
    '...#####...',
    '...#####...',
    '.#######...',
    '.#######...',
    '########...',
    '.#######...',
    '...##......',
  ],
] as const satisfies readonly (readonly string[])[];

/** And of the seedhouse. */
export const SEEDHOUSE_RAISED = [
  [
    '...........',
    '...........',
    '...........',
    '...........',
    '...........',
    '...........',
    '...........',
    '...........',
    '...####....',
    '..######...',
    '..######...',
    '..######...',
    '..######...',
    '...........',
  ],
] as const satisfies readonly (readonly string[])[];
