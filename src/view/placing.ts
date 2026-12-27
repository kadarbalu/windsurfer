import type * as THREE from 'three';
import { island, type Point } from '../cruise/island';

/** Where something is built, and how many metres around its middle plants keep clear. */
export interface Site extends Point {
  readonly room: number;
}

/** Metres between tries. Nothing looked for here is reached and left again within this. */
const STRIDE = 5;

/** From a place, the first point further north where `isReached` holds, or undefined if there is none before `limit`. */
export function firstNorthOf(from: Point, limit: number, isReached: (x: number, z: number) => boolean): Point | undefined {
  const { x } = from;
  let before = from.z;
  while (!isReached(x, before - STRIDE)) {
    before -= STRIDE;
    if (before < limit) return undefined;
  }
  let after = before - STRIDE;
  for (let i = 0; i < 9; i++) {
    const middle = (before + after) / 2;
    if (isReached(x, middle)) after = middle;
    else before = middle;
  }
  return { x, z: after };
}

/** The point this far inland from the south coast, straight north of its shoreline. */
export function inlandOfSouthCoast(x: number, metres: number): Point {
  const { south, north } = island.bounds;
  return firstNorthOf({ x, z: south }, north, (px, pz) => island.nearestCoast(px, pz).distance <= -metres)!;
}

/** Whether the ground rises and falls less than a metre within two metres of a point. */
export function isLevel({ x, z }: Point) {
  const height = island.elevationAt(x, z);
  const around = [[2, 0], [-2, 0], [0, 2], [0, -2]] as const;
  return around.every(([dx, dz]) => Math.abs(island.elevationAt(x + dx, z + dz) - height) < 1);
}

/** The turn that makes a shape built to face south look towards a point. */
export const facing = (from: Point, towards: Point) => Math.atan2(towards.x - from.x, towards.z - from.z);

/** Turns the parts of something built on the origin, and moves them to their place. */
export function put(parts: readonly THREE.BufferGeometry[], { x, z }: Point, height: number, turn: number) {
  for (const part of parts) part.rotateY(turn).translate(x, height, z);
  return parts;
}
