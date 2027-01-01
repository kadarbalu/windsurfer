import * as THREE from 'three';

/** How many points the edge gets for each one that it is drawn through. */
const FINENESS = 10;

/** The shape of a board seen from above, the same on both sides of its middle line. */
export interface Outline {
  /** How far behind the middle of the rig the tips are. The nose is in front of it, so that is negative. */
  readonly nose: number;
  readonly tail: number;
  /** The right edge from the nose to the tail, as distances from the middle line and behind the middle of the rig. */
  readonly edge: readonly THREE.Vector2[];
  /** Half the board's width at a distance behind the middle of the rig. */
  halfWidth(z: number): number;
}

/** A smooth outline through points on the right edge. The first and last are the tips, on the middle line. */
export function createOutline(...through: readonly (readonly [aside: number, behind: number])[]): Outline {
  // Drawn all the way round, so that the tips come out round and not as corners.
  const right = through.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const left = right.slice(1, -1).reverse().map(({ x, z }) => new THREE.Vector3(-x, 0, z));
  const round = new THREE.CatmullRomCurve3([...right, ...left], true, 'centripetal');
  const half = right.length - 1;
  const edge = Array.from({ length: half * FINENESS + 1 }, (_, i) => {
    const { x, z } = round.getPoint(i / (half * FINENESS * 2));
    return new THREE.Vector2(Math.max(x, 0), z);
  });
  const [nose, tail] = [edge[0]!.y, edge.at(-1)!.y];
  return {
    nose,
    tail,
    edge,
    halfWidth(z) {
      const next = edge.findIndex(({ y }) => y >= z);
      if (next <= 0) return 0;
      const [before, after] = [edge[next - 1]!, edge[next]!];
      return THREE.MathUtils.mapLinear(z, before.y, after.y, before.x, after.x);
    },
  };
}
