import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

interface HeadMaterials {
  readonly skin: THREE.Material;
  readonly hair: THREE.Material;
  readonly cap: THREE.Material;
  readonly brim: THREE.Material;
}

/** A ball stretched to the given half sizes, with its middle at the given point. */
const ball = (size: readonly [number, number, number], at: readonly [number, number, number], turned = 0) =>
  new THREE.SphereGeometry(1, 20, 14).scale(...size).rotateY(turned).translate(...at);

/** The face and skull in one shape, which narrows to the chin and tucks in at the neck. */
function createSkull() {
  // Its seam runs down the back, under the hair.
  const skull = new THREE.SphereGeometry(1, 28, 20, Math.PI / 2);
  const points = skull.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const low = Math.max(0, -points.getY(i));
    const [x, z] = [points.getX(i), points.getZ(i)];
    points.setX(i, x * (1 - 0.24 * low));
    points.setZ(i, z * (1 - (z > 0 ? 0.4 : 0.08) * low));
  }
  skull.scale(0.1, 0.137, 0.116);
  skull.computeVertexNormals();
  return skull;
}

/** Follows the back of the cap and droops at its sides. */
function createBrim() {
  const outline = new THREE.Shape();
  outline.absellipse(0, 0, 0.1, 0.13, 0, Math.PI, false, 0);
  const brim = new THREE.ExtrudeGeometry(outline, {
    depth: 0.006,
    bevelSize: 0.005,
    bevelThickness: 0.004,
    bevelSegments: 2,
    curveSegments: 20,
  });
  brim.rotateX(Math.PI / 2 + 0.38);
  const points = brim.getAttribute('position');
  for (let i = 0; i < points.count; i++) points.setY(i, points.getY(i) - 2.4 * points.getX(i) ** 2);
  brim.computeVertexNormals();
  return brim.translate(0, 0.046, 0.088);
}

/** A head in a cap worn backwards and sunglasses. It looks along -z, with its middle at the origin. */
export function createHead({ skin, hair, cap, brim }: HeadMaterials) {
  const head = new THREE.Group();
  const add = (material: THREE.Material, ...shapes: THREE.BufferGeometry[]) =>
    head.add(new THREE.Mesh(mergeGeometries(shapes), material));

  const ears = [-1, 1].map((side) => ball([0.013, 0.03, 0.021], [side * 0.099, -0.002, 0.014]));
  add(skin, createSkull(), ball([0.013, 0.024, 0.02], [0, -0.014, -0.112]), ...ears);
  // At the nape, below the cap.
  add(hair, ball([0.092, 0.07, 0.07], [0, -0.012, 0.052]));

  const crown = new THREE.SphereGeometry(0.128, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  add(cap, crown.scale(0.92, 0.94, 1.02).rotateX(0.1).translate(0, 0.043, 0.01), ball([0.013, 0.007, 0.013], [0, 0.163, 0.022]));
  add(brim, createBrim());

  const glasses = new THREE.MeshStandardMaterial({ color: 0x15202b, roughness: 0.25 });
  const arms = [-1, 1].map((side) =>
    new THREE.BoxGeometry(0.006, 0.01, 0.1).rotateY(side * 0.17).translate(side * 0.094, 0.022, -0.035),
  );
  const lenses = [-1, 1].map((side) => ball([0.034, 0.025, 0.014], [side * 0.043, 0.018, -0.098], side * -0.42));
  add(glasses, ...lenses, ...arms, new THREE.BoxGeometry(0.03, 0.008, 0.008).translate(0, 0.024, -0.112));
  return head;
}
