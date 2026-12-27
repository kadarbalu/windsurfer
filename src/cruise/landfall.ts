import { island, type Point } from './island';

/** How close the middle of the rig can come to land, in metres. */
const CLEARANCE = 2.2;
/** How quickly running straight into land takes the speed away, per second. A glancing touch takes far less. */
const GRIP = 4;

/**
 * Keeps a rig that moves from `from` to `to` off the land. It slides along the shore,
 * and `drag` is how strongly the shore slows it: 0 in open water, most when head-on.
 */
export function slideAlongShore(from: Point, to: Point): { position: Point; drag: number } {
  let position = to;
  let headOn = 0;
  const travel = Math.hypot(to.x - from.x, to.z - from.z);
  // A corner can push the rig from one wall into another, so look again a few times.
  for (let attempt = 0; attempt < 4; attempt++) {
    const { distance, point } = island.nearestShore(position.x, position.z);
    if (distance >= CLEARANCE) return { position, drag: headOn ** 2 * GRIP };
    const away = Math.sign(distance) || 1;
    const gap = Math.max(Math.abs(distance), 1e-6);
    const seawardX = ((position.x - point.x) / gap) * away;
    const seawardZ = ((position.z - point.z) / gap) * away;
    if (travel > 0) {
      const into = -((to.x - from.x) * seawardX + (to.z - from.z) * seawardZ) / travel;
      headOn = Math.max(headOn, into);
    }
    // A hair beyond the clearance, so rounding can't keep the rig in contact.
    position = {
      x: point.x + seawardX * (CLEARANCE + 1e-4),
      z: point.z + seawardZ * (CLEARANCE + 1e-4),
    };
  }
  return { position: from, drag: GRIP };
}
