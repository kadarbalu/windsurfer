/** How much is drawn. A slower computer gets by with less. */
export interface Richness {
  /** Share of the full number of pixels in each direction. */
  readonly sharpness: number;
  /** Plants nearer than this many metres have all their faces. */
  readonly finePlants: number;
  /** How many times longer than at best the land's shadows wait before they are drawn again. */
  readonly shadowPause: number;
}

/** From the fullest picture to the plainest, in steps small enough to go by unnoticed. */
export const RICHNESS: readonly Richness[] = [
  { sharpness: 1, finePlants: 240, shadowPause: 1 },
  { sharpness: 0.8, finePlants: 170, shadowPause: 1.5 },
  { sharpness: 0.64, finePlants: 115, shadowPause: 2 },
  { sharpness: 0.5, finePlants: 70, shadowPause: 2.5 },
];
