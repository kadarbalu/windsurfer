import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BoardDesign } from './boards';
import { createSheet, steps } from './sheet';
import { DECK } from './tackSteps';

/** How far from the middle of a strap each end is screwed down. */
const SCREW = 0.1;
/** Half a strap from end to end, lying flat where it is screwed down and arching between. */
const ARCH = [[0.118, 0.003], [SCREW, 0.0035], [0.084, 0.012], [0.07, 0.039], [0.04, 0.062], [0, 0.068]] as const;
/** Half the width and thickness: of the webbing at the ends, and of the padding between. */
const WEBBING = { width: 0.017, thickness: 0.0025 } as const;
const PADDING = { width: 0.027, thickness: 0.0075 } as const;

/** One strap lengthwise over the origin. Its `aAcross` runs from -1 to 1 across the padding, and is 0 on the webbing. */
function createStrap() {
  const arch = new THREE.CatmullRomCurve3(
    [...ARCH.map(([z, y]) => new THREE.Vector3(0, y, -z)), ...ARCH.slice(0, -1).reverse().map(([z, y]) => new THREE.Vector3(0, y, z))],
    false,
    'centripetal',
  );
  const square = (n: number) => Math.sign(n) * Math.abs(n) ** 0.6;
  const across: number[][][] = [];
  const rows = steps(0, 1, 44).map((along) => {
    const middle = arch.getPointAt(along);
    const tangent = arch.getTangentAt(along);
    const padded = THREE.MathUtils.smoothstep(Math.min(along, 1 - along), 0.16, 0.24);
    const width = THREE.MathUtils.lerp(WEBBING.width, PADDING.width, padded);
    const thickness = THREE.MathUtils.lerp(WEBBING.thickness, PADDING.thickness, padded);
    const around = steps(0, Math.PI * 2, 20).slice(0, -1);
    across.push(around.map((turn) => [square(Math.cos(turn)) * padded]));
    return around.map((turn) => {
      const out = square(Math.sin(turn)) * thickness;
      return new THREE.Vector3(square(Math.cos(turn)) * width, middle.y + tangent.z * out, middle.z - tangent.y * out);
    });
  });
  return createSheet(rows, { ring: true, extra: { aAcross: across } });
}

/** A washer and the head of its screw, at both ends of a strap over the origin. */
function createFixings() {
  return [-SCREW, SCREW].flatMap((z) => [
    new THREE.CylinderGeometry(0.0115, 0.0125, 0.003, 20).translate(0, 0.0072, z),
    new THREE.SphereGeometry(0.0075, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, 0.0085, z),
  ]);
}

/** All the straps of a board, and what holds them down. */
export function createFootstraps({ straps }: BoardDesign) {
  const place = (shape: THREE.BufferGeometry, { x, z, turn = 0 }: (typeof straps)[number]) => shape.rotateY(-turn).translate(x, DECK, z);
  return {
    straps: mergeGeometries(straps.map((strap) => place(createStrap(), strap))),
    fixings: mergeGeometries(straps.flatMap((strap) => createFixings().map((fixing) => place(fixing, strap)))),
  };
}
