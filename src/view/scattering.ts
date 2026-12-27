import * as THREE from 'three';
import { createRandom, type Random } from '../random';
import type { Detail } from './plants';
import { RICHNESS } from './richness';
import { PAINTED } from './shapes';

/** Where one plant, boulder or parasol stands. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** 1 is the size the shape was made at. */
  readonly size: number;
}

/** How far the camera has to come back before the finer plants return, as a share of that distance. */
const HYSTERESIS = 0.08;
/** Neighbours along this many metres of coast are drawn together, so whatever is out of view costs nothing. */
const PIECE = 150;

/** Draws many copies of a shape at once, each turned and tinted a little differently, around a middle. */
function copyTo(shape: THREE.BufferGeometry, spots: readonly Spot[], middle: THREE.Vector3, seed: number) {
  const random = createRandom(seed);
  const copies = new THREE.InstancedMesh(shape, PAINTED, spots.length);
  const place = new THREE.Object3D();
  const tint = new THREE.Color();
  spots.forEach(({ x, y, z, size }, i) => {
    place.position.set(x, y - 0.1, z).sub(middle);
    place.rotation.y = random() * Math.PI * 2;
    place.scale.setScalar(size);
    place.updateMatrix();
    copies.setMatrixAt(i, place.matrix);
    copies.setColorAt(i, tint.setRGB(0.88 + random() * 0.24, 0.9 + random() * 0.18, 0.85 + random() * 0.2));
  });
  copies.castShadow = copies.receiveShadow = true;
  return copies;
}

/**
 * Puts a shape on every spot, piece by piece along the coast. Each piece has its own shape, simpler from afar:
 * `drawFinelyWithin` sets from how far.
 */
export function plantAlong(
  shapeOf: (random: Random, detail: Detail) => THREE.BufferGeometry,
  spots: readonly Spot[],
  seed: number,
) {
  const pieces = new Map<number, Spot[]>();
  for (const spot of spots) {
    const piece = Math.floor(spot.x / PIECE);
    pieces.set(piece, [...(pieces.get(piece) ?? []), spot]);
  }
  return [...pieces].map(([piece, members]) => {
    const middle = new THREE.Box3().setFromPoints(members.map(({ x, y, z }) => new THREE.Vector3(x, y, z))).getCenter(new THREE.Vector3());
    const pieceSeed = seed + piece * 101;
    const drawn = new THREE.LOD();
    drawn.position.copy(middle);
    (['near', 'far'] as const).forEach((detail) => {
      // The same random numbers for both, so that little changes when one takes over from the other.
      const copies = copyTo(shapeOf(createRandom(pieceSeed), detail), members, middle, pieceSeed);
      drawn.addLevel(copies, detail === 'near' ? 0 : RICHNESS[0]!.finePlants, HYSTERESIS);
    });
    return drawn;
  });
}

/** Draws planted pieces nearer than this many metres with all their faces. */
export function drawFinelyWithin(metres: number, planted: readonly THREE.LOD[]) {
  for (const { levels } of planted) levels[1]!.distance = metres;
}
