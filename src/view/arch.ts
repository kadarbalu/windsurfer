import * as THREE from 'three';
import { archSections } from '../cruise/archRock';
import { createRandom } from '../random';
import { createGroundMaterial } from './ground';

const SIDES = 28;
/** How far the feet go on below the water's surface. */
const BELOW_WATER = 3;

/** The rock of the sea arch: one bent mass from the headland to the pillar, layered like the cliffs. */
export function createArch() {
  const random = createRandom(41);
  const waves = Array.from({ length: 5 }, () => ({
    along: 12 + random() * 42,
    around: Math.ceil(random() * 3),
    start: random() * 6,
  }));
  const points: number[] = [];
  for (const { share, x, y, z, angle, thickness, widening, upright } of archSections) {
    for (let side = 0; side <= SIDES; side++) {
      const around = ((side % SIDES) / SIDES) * Math.PI * 2;
      // From 0 to 1. Dents only make the rock thinner, and hardly at the feet, which stop the rig.
      const dent = 0.5 + waves.reduce((sum, wave) => sum + Math.sin(share * wave.along + around * wave.around + wave.start), 0) / 10;
      const radius = thickness * (1 - 0.14 * dent * (1 - 0.9 * upright));
      const outward = Math.cos(around) * radius;
      points.push(
        x + Math.sin(around) * radius * widening,
        Math.max(-BELOW_WATER, y + outward * Math.sin(angle)),
        z + outward * Math.cos(angle),
      );
    }
  }
  const faces: number[] = [];
  for (let ring = 0; ring + 1 < archSections.length; ring++) {
    for (let side = 0; side < SIDES; side++) {
      const a = ring * (SIDES + 1) + side;
      const b = a + SIDES + 1;
      faces.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const rock = new THREE.BufferGeometry();
  rock.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  rock.setAttribute('uses', new THREE.Float32BufferAttribute(new Float32Array((points.length / 3) * 2), 2));
  rock.setIndex(faces);
  rock.computeVertexNormals();
  const arch = new THREE.Mesh(rock, createGroundMaterial());
  arch.castShadow = arch.receiveShadow = true;
  return arch;
}
