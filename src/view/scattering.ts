import * as THREE from 'three';
import { createRandom, type Random } from '../random';
import type { Detail } from './plants';
import { RICHNESS } from './richness';
import { PAINTED } from './shapes';

/** Where one plant, stone or parasol stands. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** 1 is the size the shape was made at. */
  readonly size: number;
  /** Which way it stands up, if not straight. Whatever has this is already set into the ground at exactly this height. */
  readonly up?: THREE.Vector3;
}

/** How far the camera has to come back before the finer plants return, as a share of the distance where they went. */
const HYSTERESIS = 0.08;
/** Neighbours within a square of this many metres are drawn together, so whatever is out of view costs nothing. */
const PIECE = 150;
/** Trunks and stems start this far below the ground, in metres. */
const ROOTED = 0.1;
const STRAIGHT_UP = new THREE.Vector3(0, 1, 0);

/** Sorts spots into the squares of a grid with cells of `size` metres, each with its middle and how far its spots are from there. */
export function squaresOf(spots: readonly Spot[], size: number) {
  const squares = new Map<string, { readonly column: number; readonly row: number; readonly members: Spot[] }>();
  for (const spot of spots) {
    const [column, row] = [Math.floor(spot.x / size), Math.floor(spot.z / size)];
    const name = `${column} ${row}`;
    if (!squares.has(name)) squares.set(name, { column, row, members: [] });
    squares.get(name)!.members.push(spot);
  }
  return [...squares.values()].map((square) => {
    const places = square.members.map(({ x, y, z }) => new THREE.Vector3(x, y, z));
    const middle = new THREE.Box3().setFromPoints(places).getCenter(new THREE.Vector3());
    return { ...square, middle, reach: Math.max(...places.map((place) => place.distanceTo(middle))) };
  });
}

/** Draws many copies of a shape at once, each turned and tinted a little differently, around a middle. */
export function copyTo(shape: THREE.BufferGeometry, material: THREE.Material, spots: readonly Spot[], middle: THREE.Vector3, seed: number) {
  const random = createRandom(seed);
  const copies = new THREE.InstancedMesh(shape, material, spots.length);
  const place = new THREE.Object3D();
  const turn = new THREE.Quaternion();
  const tint = new THREE.Color();
  spots.forEach(({ x, y, z, size, up = STRAIGHT_UP }, i) => {
    place.position.set(x, y, z).sub(middle);
    place.quaternion
      .setFromUnitVectors(STRAIGHT_UP, up)
      .multiply(turn.setFromAxisAngle(STRAIGHT_UP, random() * Math.PI * 2));
    place.scale.setScalar(size);
    place.updateMatrix();
    copies.setMatrixAt(i, place.matrix);
    copies.setColorAt(i, tint.setRGB(0.88 + random() * 0.24, 0.9 + random() * 0.18, 0.85 + random() * 0.2));
  });
  copies.castShadow = copies.receiveShadow = true;
  return copies;
}

/** A piece of the planting: finer shapes for nearby and simpler ones for afar. */
export interface Planted {
  readonly drawn: THREE.LOD;
  /** Draws the finer shapes when any plant of the piece is nearer than this many metres. */
  drawFinelyWithin(metres: number): void;
}

/** Puts a shape on every spot, piece by piece. Each piece has its own shape. */
export function plantAlong(
  shapeOf: (random: Random, detail: Detail) => THREE.BufferGeometry,
  spots: readonly Spot[],
  seed: number,
  material: THREE.Material = PAINTED,
): Planted[] {
  const rooted = spots.map((spot) => (spot.up ? spot : { ...spot, y: spot.y - ROOTED }));
  return squaresOf(rooted, PIECE).map(({ column, row, middle, reach, members }) => {
    const pieceSeed = seed + column * 101 + row * 1009;
    const drawn = new THREE.LOD();
    drawn.position.copy(middle);
    // The same random numbers for both, so that little changes when one takes over from the other.
    const [near, far] = (['near', 'far'] as const).map((detail) =>
      copyTo(shapeOf(createRandom(pieceSeed), detail), material, members, middle, pieceSeed),
    );
    drawn.addLevel(near!, 0).addLevel(far!, 0, HYSTERESIS);
    const drawFinelyWithin = (metres: number) => {
      drawn.levels[1]!.distance = metres + reach;
    };
    drawFinelyWithin(RICHNESS[0]!.finePlants);
    return { drawn, drawFinelyWithin };
  });
}
