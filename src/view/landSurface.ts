import * as THREE from 'three';
import { smooth } from '../angles';
import { island, type Point } from '../cruise/island';
import type { Random } from '../random';
import type { Spot } from './scattering';
import { terracesAt } from './terraces';
import { villageAt } from './village';

const CELL = 3;
/** Points of the grid this close to the shoreline are pulled onto it, in metres. */
const PULLED = CELL * 0.6;
/** Fallen needles lie this many metres around a pine of size 1, thinner towards the edge. */
const NEEDLES_REACH = 5.5;
/** Land that is higher than this so many metres from the water is a cliff, and stones have fallen to its foot. */
const CLIFF = { inland: 18, height: 9 };
/** Only ground this close to the water, in metres, can be the foot of a cliff. */
const CLIFF_FOOT = 18;

/** How much the ground at a place by the water lies below a cliff, from 0 to 1. `inland` is how far the place is from `shore`. */
function cliffAbove(x: number, z: number, inland: number, shore: Point) {
  if (inland > CLIFF_FOOT) return 0;
  // The islets and the arch's pillar are bare rock all round.
  if (island.nearestCoast(x, z).distance > 0) return 1;
  const further = CLIFF.inland / inland;
  const height = island.elevationAt(shore.x + (x - shore.x) * further, shore.z + (z - shore.z) * further);
  return smooth((height - CLIFF.height) / 5);
}

/** A stone may be lowered by this share of its reach to fill a hollow below its rim, or little of it would show. */
const DEEPEST_BED = 0.18;

/** A place on the ground as it is drawn, which bulges and dips a little between the points of its grid. */
export interface Footing {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Straight away from the ground. */
  readonly up: THREE.Vector3;
  /** About how many metres it is to the water. */
  readonly inland: number;
  /** How much the place is at the foot of a cliff, from 0 to 1. */
  readonly belowCliff: number;
}

/** The land's surface, as a grid whose edge is pulled onto the shoreline so the coast is smooth. */
export function createLandSurface() {
  const { west, east, north, south } = island.bounds;
  const columns = Math.ceil((east - west) / CELL);
  const rows = Math.ceil((south - north) / CELL);
  const positions = new Float32Array((columns + 1) * (rows + 1) * 3);
  /** How much each point is paved by the village, tilled for the terraces, covered by fallen needles, and at the foot of a cliff. */
  const uses = new Float32Array((columns + 1) * (rows + 1) * 4);
  /** Metres to the water, 0 on the shoreline and below zero off it. */
  const inlands = new Float32Array((columns + 1) * (rows + 1));
  for (let i = 0; i < inlands.length; i++) {
    let x = west + (i % (columns + 1)) * CELL;
    let z = north + Math.floor(i / (columns + 1)) * CELL;
    let y = 0;
    // Under the piers is the sea bed. The grid is too coarse for them, and its corners would stick out of their sides.
    const { distance, point } = island.nearestGround(x, z);
    if (Math.abs(distance) < PULLED) {
      // On the line itself there is no telling which way is inland, so look from where the point was.
      const inland = -Math.sign(distance) / Math.max(Math.abs(distance), 1e-3);
      uses[i * 4 + 3] = cliffAbove(point.x + (x - point.x) * inland, point.z + (z - point.z) * inland, 1, point);
      ({ x, z } = point);
    } else {
      inlands[i] = -distance;
      if (distance < 0) {
        y = island.elevationAt(x, z);
        uses.set([villageAt(x, z, -distance), terracesAt(x, z, y), 0, cliffAbove(x, z, -distance, point)], i * 4);
      }
    }
    positions.set([x, y, z], i * 3);
  }

  const isDrawn = (a: number, b: number, c: number) => inlands[a]! > 0 || inlands[b]! > 0 || inlands[c]! > 0;
  /** The corners of a cell's two faces. */
  const facesOf = (column: number, row: number) => {
    const i = row * (columns + 1) + column;
    return [
      [i, i + columns + 1, i + 1],
      [i + 1, i + columns + 1, i + columns + 2],
    ] as const;
  };
  const indices: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      for (const [a, b, c] of facesOf(column, row)) if (isDrawn(a, b, c)) indices.push(a, b, c);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  shape.setAttribute('uses', new THREE.BufferAttribute(uses, 4));
  shape.setIndex(indices);
  shape.computeVertexNormals();

  /** The ground at a place if this face lies there. */
  function footingOn(a: number, b: number, c: number, x: number, z: number): Footing | undefined {
    const [ax, ay, az] = [positions[a * 3]!, positions[a * 3 + 1]!, positions[a * 3 + 2]!];
    const [bx, by, bz] = [positions[b * 3]! - ax, positions[b * 3 + 1]! - ay, positions[b * 3 + 2]! - az];
    const [cx, cy, cz] = [positions[c * 3]! - ax, positions[c * 3 + 1]! - ay, positions[c * 3 + 2]! - az];
    const area = bx * cz - bz * cx;
    if (area === 0) return undefined;
    const towardsB = ((x - ax) * cz - (z - az) * cx) / area;
    const towardsC = ((z - az) * bx - (x - ax) * bz) / area;
    if (towardsB < 0 || towardsC < 0 || towardsB + towardsC > 1 || !isDrawn(a, b, c)) return undefined;
    const between = (atA: number, atB: number, atC: number) => atA + (atB - atA) * towardsB + (atC - atA) * towardsC;
    return {
      x,
      y: ay + by * towardsB + cy * towardsC,
      z,
      up: new THREE.Vector3(by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx).multiplyScalar(-Math.sign(area)).normalize(),
      inland: between(inlands[a]!, inlands[b]!, inlands[c]!),
      belowCliff: between(uses[a * 4 + 3]!, uses[b * 4 + 3]!, uses[c * 4 + 3]!),
    };
  }

  /** The drawn ground at a place, or undefined where there is none. */
  function footingAt(x: number, z: number): Footing | undefined {
    const column = Math.floor((x - west) / CELL);
    const row = Math.floor((z - north) / CELL);
    // The pull at the shoreline can move a face into the next cell.
    for (const acrossBy of [0, -1, 1]) {
      for (const downBy of [0, -1, 1]) {
        const [c, r] = [column + acrossBy, row + downBy];
        if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
        for (const corners of facesOf(c, r)) {
          const footing = footingOn(...corners, x, z);
          if (footing) return footing;
        }
      }
    }
    return undefined;
  }

  return {
    shape,
    footingAt,
    /**
     * Where a stone that reaches `reach` metres from its middle lies with its whole rim in the ground. It is lower than
     * the footing where the ground curves away. Undefined where the ground falls off too much to hold it.
     */
    bedAt({ x, y, z, up }: Footing, reach: number): Spot | undefined {
      let drop = 0;
      for (let i = 0; i < 16; i++) {
        const out = reach * (i % 2 ? 0.9 : 0.5);
        const [dx, dz] = [Math.sin((i / 16) * Math.PI * 2) * out, Math.cos((i / 16) * Math.PI * 2) * out];
        const around = footingAt(x + dx, z + dz);
        drop = Math.max(drop, y - (up.x * dx + up.z * dz) / up.y - (around?.y ?? 0));
      }
      return drop < reach * DEEPEST_BED ? { x, y: y - drop, z, size: reach, up } : undefined;
    },
    /** Tries `tries` random places in each cell that is at most `reach` metres from the water. */
    forPlacesNearShore(random: Random, reach: number, tries: number, visit: (footing: Footing) => void) {
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const inland = inlands[row * (columns + 1) + column]!;
          if (inland < -CELL || inland > reach + CELL) continue;
          for (let i = 0; i < tries; i++) {
            const footing = footingAt(west + (column + random()) * CELL, north + (row + random()) * CELL);
            if (footing && footing.inland < reach) visit(footing);
          }
        }
      }
    },
    /** Strews fallen needles under the pines. Only before the ground is first drawn. */
    layNeedles(pines: readonly Spot[]) {
      for (const { x, z, size } of pines) {
        const reach = NEEDLES_REACH * size;
        for (let row = Math.ceil((z - reach - north) / CELL); row <= (z + reach - north) / CELL; row++) {
          for (let column = Math.ceil((x - reach - west) / CELL); column <= (x + reach - west) / CELL; column++) {
            const i = row * (columns + 1) + column;
            const away = Math.hypot(positions[i * 3]! - x, positions[i * 3 + 2]! - z);
            uses[i * 4 + 2] = Math.max(uses[i * 4 + 2]!, smooth((1 - away / reach) * 1.6));
          }
        }
      }
    },
  };
}

export type LandSurface = ReturnType<typeof createLandSurface>;
