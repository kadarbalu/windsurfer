/** How much is drawn. A slower computer gets by with less. */
export interface Richness {
  /** Share of the full number of pixels in each direction. */
  readonly sharpness: number;
  /** Plants nearer than this many metres have all their faces. */
  readonly finePlants: number;
  /** How many times longer than at best the land's shadows wait before they are drawn again. */
  readonly shadowPauses: number;
}

/** From the fullest picture to the plainest, in steps small enough to go by unnoticed. */
export const RICHNESS: readonly Richness[] = [
  { sharpness: 1, finePlants: 130, shadowPauses: 1 },
  { sharpness: 0.8, finePlants: 90, shadowPauses: 1.25 },
  { sharpness: 0.64, finePlants: 60, shadowPauses: 1.5 },
  { sharpness: 0.5, finePlants: 35, shadowPauses: 2 },
];
