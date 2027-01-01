/** How much is drawn. A slower computer gets by with less. */
export interface Richness {
  /** Pixels drawn for each point of the page in each direction, at most. */
  readonly sharpest: number;
  /** Share of those pixels that is drawn, in each direction. */
  readonly sharpness: number;
  /** Plants nearer than this many metres have all their faces. */
  readonly finePlants: number;
  /** Share of the tufts near the shore that is drawn. */
  readonly tufts: number;
  /** How many times longer than at best the land's shadows wait before they are drawn again. */
  readonly shadowPauses: number;
}

/**
 * From the fullest picture to the plainest, in steps small enough to go by unnoticed.
 * More than 2 pixels per point cost a lot and are hard to see. The limit falls too, because a slow computer
 * with a very sharp screen needs a picture as plain as 0.75 pixels per point.
 */
export const RICHNESS: readonly Richness[] = [
  { sharpest: 2, sharpness: 1, finePlants: 130, tufts: 1, shadowPauses: 1 },
  { sharpest: 1.8, sharpness: 0.8, finePlants: 90, tufts: 0.6, shadowPauses: 1.25 },
  { sharpest: 1.6, sharpness: 0.64, finePlants: 60, tufts: 0.35, shadowPauses: 1.5 },
  { sharpest: 1.5, sharpness: 0.5, finePlants: 35, tufts: 0.15, shadowPauses: 2 },
];
