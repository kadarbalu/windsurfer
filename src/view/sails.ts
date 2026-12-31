/** The colours of a sail, as the player can choose them. */
export interface SailColours {
  readonly name: string;
  /** The head and the foot. */
  readonly main: number;
  readonly accent: number;
  readonly pale: number;
}

/** The first is the one a cruise begins with unless the player chooses another. */
export const SAILS: readonly SailColours[] = [
  { name: 'Coral', main: 0xff5a3c, accent: 0xffb02e, pale: 0xfff3d6 },
  { name: 'Lemon', main: 0xffc21f, accent: 0xff7a45, pale: 0xfff6dc },
  { name: 'Bougainvillea', main: 0xd8287a, accent: 0xff9db0, pale: 0xfff0ea },
  { name: 'Pine', main: 0x1f8a5b, accent: 0xf4d35e, pale: 0xf7f3dc },
  { name: 'Navy', main: 0x20418f, accent: 0xf0503c, pale: 0xffffff },
];

/** The clear film in every sail's window. */
export const FILM = 0xbfe9ea;

/** The panels from foot to head, each up to the level given, where 0 is the foot and 1 the head. One of them is the `clear` window. */
export const PANELS: readonly { readonly top: number; colourOn(sail: SailColours): number; readonly clear?: true }[] = [
  { top: 0.175, colourOn: ({ main }) => main },
  { top: 0.4, colourOn: () => FILM, clear: true },
  { top: 0.5, colourOn: ({ pale }) => pale },
  { top: 0.65, colourOn: ({ accent }) => accent },
  { top: 1, colourOn: ({ main }) => main },
];
