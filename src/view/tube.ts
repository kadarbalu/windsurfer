import * as THREE from 'three';
import { steps } from './sheet';

interface Section {
  /** Its radius in metres, or that at each share of the way along, from 0 to 1. */
  readonly radius: number | ((along: number) => number);
  /** Over what share of the way each end is rounded off and closed. Without it the ends are open. */
  readonly rounding?: number;
  /** How much higher than wide it is, for a curve that lies level. */
  readonly tall?: number;
  readonly lengthwise?: number;
  readonly around?: number;
}

/** How near the ends of the curve the slope is taken. */
const NEAR = 1e-3;

/**
 * A tube along a curve that nowhere runs straight up. Its `uv` are metres along it and the share of the way around.
 */
export function createTube(
  curve: THREE.Curve<THREE.Vector3>,
  { radius, rounding = 0, tall = 1, lengthwise = 32, around = 12 }: Section,
) {
  const radiusAt = (along: number) => {
    const full = typeof radius === 'number' ? radius : radius(along);
    const toEnd = rounding > 0 ? Math.min(1, Math.min(along, 1 - along) / rounding) : 1;
    return full * Math.sqrt(1 - (1 - toEnd) ** 2);
  };
  // Close together where the ends are round.
  const rings = steps(rounding, 1 - rounding, lengthwise);
  if (rounding > 0) {
    const end = steps(0, Math.PI / 2, 5).slice(0, -1).map((turn) => rounding * (1 - Math.cos(turn)));
    rings.unshift(...end);
    rings.push(...end.map((along) => 1 - along).reverse());
  }
  const length = curve.getLength();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const [tangent, aside, upwards, out] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  rings.forEach((along, i) => {
    const middle = curve.getPointAt(along);
    curve.getTangentAt(along, tangent);
    aside.set(-tangent.z, 0, tangent.x).normalize();
    upwards.crossVectors(aside, tangent);
    const reach = radiusAt(along);
    const [before, after] = [Math.max(along - NEAR, 0), Math.min(along + NEAR, 1)];
    const widens = (radiusAt(after) - radiusAt(before)) / ((after - before) * length);
    for (let j = 0; j <= around; j++) {
      const angle = (j / around) * Math.PI * 2;
      const [across, up] = [Math.sin(angle), -Math.cos(angle)];
      out.copy(middle).addScaledVector(aside, across * reach).addScaledVector(upwards, up * reach * tall);
      positions.push(...out.toArray());
      out.copy(aside).multiplyScalar(across).addScaledVector(upwards, up / tall).normalize().addScaledVector(tangent, -widens);
      normals.push(...out.normalize().toArray());
      uvs.push(along * length, j / around);
      if (i + 1 < rings.length && j < around) {
        const corner = i * (around + 1) + j;
        indices.push(corner, corner + around + 1, corner + 1, corner + 1, corner + around + 1, corner + around + 2);
      }
    }
  });
  const tube = new THREE.BufferGeometry();
  tube.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  tube.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  tube.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  tube.setIndex(indices);
  return tube;
}
