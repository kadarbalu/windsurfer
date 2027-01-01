import * as THREE from 'three';

interface Section {
  /** How thick it is at a share of the way along, from 0 to 1, as a radius in metres. */
  radiusAt(along: number): number;
  /** How much higher than wide it is, for a curve that lies level. */
  readonly tall?: number;
  readonly lengthwise?: number;
  readonly around?: number;
}

/** How near the ends of the curve the slope is taken. */
const NEAR = 1e-3;

/**
 * A rod along a curve that may get thicker and thinner. A radius of 0 at an end closes it. Its `uv` are metres along it
 * and the share of the way around.
 */
export function createRod(curve: THREE.Curve<THREE.Vector3>, { radiusAt, tall = 1, lengthwise = 32, around = 12 }: Section) {
  const length = curve.getLength();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const [tangent, aside, upwards, out] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i <= lengthwise; i++) {
    const along = i / lengthwise;
    const middle = curve.getPointAt(along);
    curve.getTangentAt(along, tangent);
    // None of these curves runs straight up.
    aside.set(-tangent.z, 0, tangent.x).normalize();
    upwards.crossVectors(aside, tangent);
    const radius = radiusAt(along);
    const [before, after] = [Math.max(along - NEAR, 0), Math.min(along + NEAR, 1)];
    const widens = (radiusAt(after) - radiusAt(before)) / ((after - before) * length);
    for (let j = 0; j <= around; j++) {
      const angle = (j / around) * Math.PI * 2;
      const [across, up] = [Math.sin(angle), -Math.cos(angle)];
      out.copy(middle).addScaledVector(aside, across * radius).addScaledVector(upwards, up * radius * tall);
      positions.push(...out.toArray());
      out.copy(aside).multiplyScalar(across).addScaledVector(upwards, up / tall).normalize().addScaledVector(tangent, -widens);
      normals.push(...out.normalize().toArray());
      uvs.push(along * length, j / around);
      if (i < lengthwise && j < around) {
        const corner = i * (around + 1) + j;
        indices.push(corner, corner + around + 1, corner + 1, corner + 1, corner + around + 1, corner + around + 2);
      }
    }
  }
  const rod = new THREE.BufferGeometry();
  rod.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  rod.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  rod.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  rod.setIndex(indices);
  return rod;
}

/** A radius that is the same all along, rounded off to nothing within `rounding` of each end, both as shares of the way. */
export const roundedEnds = (radius: number, rounding: number) => (along: number) => {
  const toEnd = Math.min(along, 1 - along) / rounding;
  return toEnd >= 1 ? radius : radius * Math.sqrt(Math.max(0, 1 - (1 - toEnd) ** 2));
};
