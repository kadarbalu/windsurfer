import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { JOINT_HEIGHT, createJoint } from './mastFoot';

/** The mast and boom in the sail's own frame: the mast stands at z = 0 and the boom runs along +z. */
export const MAST_HEIGHT = 4.5;
const MAST_FOOT_RADIUS = 0.035;
const MAST_TOP_RADIUS = 0.018;
/** Where a hand takes hold of the mast in a tack or gybe, below the boom and measured from the mast's foot. */
const MAST_HOLD_HEIGHT = 1.2;
const BETWEEN_HANDS = 0.12;
export const BOOM_HEIGHT = 1.35;
const BOOM_LENGTH = 2.2;
export const BOOM_RADIUS = 0.018;
/** With the grip around it, where the hands hold. */
export const GRIP_RADIUS = 0.02;

/** How thick the mast is at a height above its foot. */
export const mastRadius = (height: number) => THREE.MathUtils.lerp(MAST_FOOT_RADIUS, MAST_TOP_RADIUS, height / MAST_HEIGHT);

/** How thick what the hands hold is. */
export const HELD_RADII = {
  boom: GRIP_RADIUS,
  mast: mastRadius(MAST_HOLD_HEIGHT),
} as const;

/** The middle of the boom's arm on the left (-1) or right (1) of the sail, from the mast to the back. */
export const createArm = (side: number) =>
  new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.03, BOOM_HEIGHT, -0.04),
    new THREE.Vector3(side * 0.2, BOOM_HEIGHT, 0.4),
    new THREE.Vector3(side * 0.25, BOOM_HEIGHT, 1),
    new THREE.Vector3(side * 0.03, BOOM_HEIGHT, BOOM_LENGTH),
  ]);
const RIGHT_ARM = createArm(1);

/** Sets `out` to the middle of the boom on one side, `along` metres behind the mast. */
export function boomAt(out: THREE.Vector3, side: number, along: number) {
  let [near, far] = [0, 1];
  for (let i = 0; i < 12; i++) {
    const middle = (near + far) / 2;
    if (RIGHT_ARM.getPoint(middle, out).z < along) near = middle;
    else far = middle;
  }
  out.x *= side;
  return out;
}

/** Sets `out` to the middle of the mast where the upper (0) or lower (1) hand holds it. */
export const mastAt = (out: THREE.Vector3, hand: number) => out.set(0, MAST_HOLD_HEIGHT - hand * BETWEEN_HANDS, 0);

/** What the mast and the boom's arms are made of. */
export const createCarbon = () => new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.5 });

/** The mast, standing on its rubber joint. */
export function createMast() {
  const end = MAST_HEIGHT + 0.04;
  const length = end - JOINT_HEIGHT;
  const pole = new THREE.CylinderGeometry(MAST_TOP_RADIUS, MAST_FOOT_RADIUS, length, 14).translate(0, JOINT_HEIGHT + length / 2, 0);
  const top = new THREE.SphereGeometry(MAST_TOP_RADIUS, 14, 10).translate(0, end, 0);
  const { rubber, cup } = createJoint();
  const mast = new THREE.Group();
  mast.add(
    new THREE.Mesh(mergeGeometries([pole, top]), createCarbon()),
    new THREE.Mesh(mergeGeometries([rubber, cup]), new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.7 })),
  );
  return mast;
}
