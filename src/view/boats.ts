import * as THREE from 'three';
import { GLASS } from './houses';
import { createRibbon, shade } from './shapes';

export interface BoatStyle {
  readonly length: number;
  readonly halfWidth: number;
  readonly hull: number;
  readonly trim: number;
  /** A working boat with a deck, a wheelhouse and a mast, or an open rowing boat. */
  readonly kind: 'fishing' | 'rowing';
}

const WOOD = [0x8a5f3c, 0xc4935f] as const;
const STATIONS = 10;
/** The stern is square, so it has to stop this far short for its corners to stay within a rounded outline. */
const STERN_SHORT = 0.4;

/** A small wooden boat afloat at height 0, its bow pointing north. It stays within its length and half width. */
export function createBoat({ length, halfWidth, hull, trim, kind }: BoatStyle) {
  const depth = kind === 'fishing' ? 0.85 : 0.5;
  // From the stern (0) to the bow (1): widest just behind the middle, and rising towards both ends.
  const line = (side: number, breadth: number, height: (t: number) => number) =>
    Array.from({ length: STATIONS + 1 }, (_, i) => {
      const t = i / STATIONS;
      const past = Math.abs(t - 0.45) / 0.55;
      const width = halfWidth * Math.sqrt(Math.max(0, 1 - past ** (t < 0.45 ? 4 : 2.2)));
      return { x: side * width * breadth, y: height(t), z: length / 2 - STERN_SHORT - t * (length - STERN_SHORT) };
    });
  const sheer = (t: number) => depth + 0.55 * depth * (t - 0.4) ** 2 * (t > 0.4 ? 3 : 1);
  const deckHeight = depth * 0.62;

  const surface = (side: number, upper: THREE.Vector3Like[], lower: THREE.Vector3Like[]) =>
    side > 0 ? createRibbon(upper, lower) : createRibbon(lower, upper);
  const keelBreadth = 0.6;
  const keel = () => -0.35;
  const shadedHull = new THREE.Color(hull).multiplyScalar(0.75).getHex();
  const sides = [-1, 1].flatMap((side) => {
    const rail = line(side, 1, sheer);
    const belowRail = line(side, 0.98, (t) => sheer(t) - 0.2);
    const insideRail = line(side, 0.86, sheer);
    return [
      shade(surface(side, rail, belowRail), trim),
      shade(surface(side, belowRail, line(side, keelBreadth, keel)), shadedHull, hull),
      shade(surface(side, insideRail, rail), trim),
      shade(surface(side, line(side, 0.82, () => deckHeight), insideRail), ...WOOD),
    ];
  });
  // The first points of the lines close the stern.
  const stern = shade(
    createRibbon([-1, 1].map((side) => line(side, 1, sheer)[0]!), [-1, 1].map((side) => line(side, keelBreadth, keel)[0]!)),
    shadedHull,
    hull,
  );
  const deck = shade(
    createRibbon(line(-1, 0.84, () => deckHeight), line(1, 0.84, () => deckHeight)),
    WOOD[1],
  );
  const bench = (z: number) =>
    shade(new THREE.BoxGeometry(halfWidth * 1.7, 0.07, 0.3).translate(0, deckHeight + 0.14, z), ...WOOD);
  if (kind === 'rowing') return [...sides, stern, deck, bench(-0.4), bench(0.7)];
  return [
    ...sides,
    stern,
    deck,
    shade(new THREE.BoxGeometry(1.15, 1.35, 1.4).translate(0, deckHeight + 0.65, 1), 0xf6efe0, 0xfffaf0),
    shade(new THREE.BoxGeometry(1.4, 0.1, 1.75).translate(0, deckHeight + 1.37, 1), trim),
    shade(new THREE.BoxGeometry(0.85, 0.5, 0.04).translate(0, deckHeight + 0.95, 0.29), GLASS),
    shade(new THREE.CylinderGeometry(0.05, 0.07, 3, 5).translate(0, deckHeight + 1.5, -0.6), ...WOOD),
    shade(new THREE.BoxGeometry(0.7, 0.35, 0.8).translate(0.1, deckHeight + 0.17, -1.4), 0x4f9aa8),
  ];
}
