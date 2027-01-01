import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BoardDesign } from './boards';
import { DECK } from './tackSteps';

/** Where the mast turns and leans on the board, in the rig's frame. */
export const MAST_FOOT = new THREE.Vector3(0, 0.12, -0.15);
/** How far above that the mast itself begins. The rubber joint is in between. */
export const JOINT_HEIGHT = 0.052;
const SLOT = { width: 0.018, frame: 0.014, height: 0.003 } as const;

const turned = (profile: readonly (readonly [radius: number, height: number])[]) =>
  new THREE.LatheGeometry(profile.map(([radius, height]) => new THREE.Vector2(radius, height)), 28);

/** A level strip with round ends, `half` metres to each side of the middle line. */
function strip(from: number, to: number, half: number) {
  const shape = new THREE.Shape();
  shape.absarc(0, -from - half, half, 0, Math.PI, false);
  shape.absarc(0, -to + half, half, Math.PI, Math.PI * 2, false);
  return shape;
}

/** What is on the board: the slot with its frame, its dark inside, and the plate that is clamped in it under the mast. */
export function createMastSlot({ slot }: BoardDesign) {
  const half = SLOT.width / 2;
  const outside = strip(slot.from, slot.to, half + SLOT.frame);
  outside.holes.push(strip(slot.from + SLOT.frame, slot.to - SLOT.frame, half));
  const frame = new THREE.ExtrudeGeometry(outside, { depth: SLOT.height, bevelEnabled: false, curveSegments: 12 });
  const inside = new THREE.ShapeGeometry(strip(slot.from + SLOT.frame, slot.to - SLOT.frame, half));
  const plate = turned([[0.044, 0], [0.044, 0.006], [0.041, 0.009], [0.027, 0.01], [0.025, 0.018], [0.014, 0.019], [0, 0.019]]);
  return {
    fittings: mergeGeometries([
      frame.rotateX(-Math.PI / 2).translate(0, DECK, 0),
      plate.translate(0, DECK, MAST_FOOT.z).toNonIndexed(),
    ]),
    inside: inside.rotateX(-Math.PI / 2).translate(0, DECK + 0.0005, 0),
  };
}

/** What goes with the mast, in the sail's frame: the rubber it bends on, and the cup it stands in. */
export const createJoint = () => ({
  rubber: turned([[0, -0.004], [0.02, -0.004], [0.021, 0.004], [0.0155, 0.014], [0.014, 0.024], [0.0155, 0.034], [0.022, 0.044], [0.022, JOINT_HEIGHT]]),
  cup: turned([[0, 0.046], [0.03, 0.046], [0.038, 0.052], [0.04, 0.058], [0.04, 0.1], [0.0385, 0.105], [0.033, 0.107]]),
});
