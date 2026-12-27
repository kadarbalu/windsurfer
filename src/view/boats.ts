import * as THREE from 'three';
import { GLASS } from './houses';
import { createRibbon, shade } from './shapes';

export interface BoatStyle {
  readonly length: number;
  readonly halfWidth: number;
  readonly hull: number;
  readonly trim: number;
  /** A working boat with a wheelhouse, an open rowing boat, or a cruising sailboat with its sails furled. */
  readonly kind: 'fishing' | 'rowing' | 'sailing';
}

const WOOD = [0x8a5f3c, 0xc4935f] as const;
const STATIONS = 10;
/** The stern is square, so it stops this share of the half width short, for its corners to stay in a rounded outline. */
const STERN_SHORT = 1 / 3;
/** From the water up to the lowest part of the rail, in metres. */
const DEPTH = { fishing: 0.85, rowing: 0.5, sailing: 1.05 };
/** From the water up to the top of a sailboat's mast, and where along the boat it stands (negative is towards the bow), in metres. */
export const MAST_TOP = 13;
export const MAST_AT = -0.9;

/** What stands on a sailboat's deck: cabin, cockpit, mast, stays and the sails, furled under covers. */
function createSailboatFittings(deck: number, cover: number) {
  const box = (width: number, height: number, depth: number, y: number, z: number) =>
    new THREE.BoxGeometry(width, height, depth).translate(0, y + height / 2, z);
  /** A thin rod between two points. */
  const rod = (from: THREE.Vector3, to: THREE.Vector3, thickness: number) => {
    const along = to.clone().sub(from);
    return new THREE.CylinderGeometry(thickness, thickness, along.length(), 5)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()))
      .translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  };
  const boomHeight = deck + 1.5;
  const head = new THREE.Vector3(0, MAST_TOP - 0.4, MAST_AT);
  const bow = new THREE.Vector3(0, deck + 0.45, -4.8);
  const metal = [0xb9c0c6, 0xe8ecee] as const;
  return [
    shade(box(1.7, 0.55, 3.6, deck, -0.3), 0xf1ece0, 0xffffff),
    ...[-1, 1].map((side) => shade(box(0.04, 0.2, 2.6, deck + 0.2, -0.3).translate(side * 0.85, 0, 0), GLASS)),
    // The cockpit and its coaming.
    shade(box(1.7, 0.05, 2.3, deck, 2.9), ...WOOD),
    ...[-1, 1].map((side) => shade(box(0.18, 0.38, 2.5, deck, 2.9).translate(side * 0.95, 0, 0), 0xffffff)),
    shade(new THREE.TorusGeometry(0.42, 0.04, 5, 14).translate(0, deck + 0.75, 3.5), ...metal),
    shade(rod(new THREE.Vector3(0, deck, MAST_AT), new THREE.Vector3(0, MAST_TOP, MAST_AT), 0.075), ...metal),
    shade(rod(new THREE.Vector3(0, boomHeight, MAST_AT), new THREE.Vector3(0, boomHeight, 3), 0.06), ...metal),
    shade(new THREE.CapsuleGeometry(0.17, 3.3, 3, 7).rotateX(Math.PI / 2).translate(0, boomHeight + 0.17, 1), cover),
    // The spreaders, the stays and the rolled-up foresail.
    shade(box(1.7, 0.05, 0.1, MAST_TOP * 0.58, MAST_AT), ...metal),
    ...[-1, 1].map((side) => shade(rod(new THREE.Vector3(side * 1.45, deck, MAST_AT + 0.2), head, 0.018), ...metal)),
    shade(rod(new THREE.Vector3(0, deck + 0.3, 4.5), head, 0.018), ...metal),
    shade(rod(bow, head.clone().lerp(bow, 0.06), 0.07), 0xf4efe2, 0xffffff),
  ];
}

/** A small boat afloat at height 0, its bow pointing north. It stays within its length and half width. */
export function createBoat({ length, halfWidth, hull, trim, kind }: BoatStyle) {
  const depth = DEPTH[kind];
  const stern = length / 2 - halfWidth * STERN_SHORT;
  // From the stern (0) to the bow (1): widest just behind the middle, and rising towards both ends.
  const line = (side: number, breadth: number, height: (t: number) => number) =>
    Array.from({ length: STATIONS + 1 }, (_, i) => {
      const t = i / STATIONS;
      const past = Math.abs(t - 0.45) / 0.55;
      const width = halfWidth * Math.sqrt(Math.max(0, 1 - past ** (t < 0.45 ? 4 : 2.2)));
      return { x: side * width * breadth, y: height(t), z: stern - t * (stern + length / 2) };
    });
  const sheer = (t: number) => depth + 0.55 * depth * (t - 0.4) ** 2 * (t > 0.4 ? 3 : 1);
  const deckHeight = depth * (kind === 'sailing' ? 0.85 : 0.62);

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
  const transom = shade(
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
  if (kind === 'rowing') return [...sides, transom, deck, bench(-0.4), bench(0.7)];
  if (kind === 'sailing') return [...sides, transom, deck, ...createSailboatFittings(deckHeight, trim)];
  return [
    ...sides,
    transom,
    deck,
    shade(new THREE.BoxGeometry(1.15, 1.35, 1.4).translate(0, deckHeight + 0.65, 1), 0xf6efe0, 0xfffaf0),
    shade(new THREE.BoxGeometry(1.4, 0.1, 1.75).translate(0, deckHeight + 1.37, 1), trim),
    shade(new THREE.BoxGeometry(0.85, 0.5, 0.04).translate(0, deckHeight + 0.95, 0.29), GLASS),
    shade(new THREE.CylinderGeometry(0.05, 0.07, 3, 5).translate(0, deckHeight + 1.5, -0.6), ...WOOD),
    shade(new THREE.BoxGeometry(0.7, 0.35, 0.8).translate(0.1, deckHeight + 0.17, -1.4), 0x4f9aa8),
  ];
}
