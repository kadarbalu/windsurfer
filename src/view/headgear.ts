import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SailColours } from './sails';

/** A ball stretched to the given half sizes, with its middle at the given point. */
const ball = (size: readonly [number, number, number], at: readonly [number, number, number], turned = 0) =>
  new THREE.SphereGeometry(1, 20, 14).scale(...size).rotateY(turned).translate(...at);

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

/** Where the middle of the model's head is, at the height of the ears, in the model's own metres. */
const MIDDLE = new THREE.Vector3(0, 1.67, 0.058);
/** How the cap compares with the model's head, which is slimmer than the cap was drawn for. */
const CAP_SIZE = new THREE.Vector3(0.8, 0.92, 0.9);
/** The model's eyes, measured from the middle of its head. */
const EYES = { aside: 0.03, up: 0.018, ahead: 0.075 } as const;

/** A cap worn backwards, some hair below it and sunglasses, to be carried by the head of the resting model. */
export function createHeadgear() {
  const cloth = (color = 0xffffff) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  // These take the colours of the sail.
  const cap = cloth();
  const brim = cloth();
  const hat = new THREE.Group();
  const crown = new THREE.SphereGeometry(0.128, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  crown.scale(0.92, 0.94, 1.02).rotateX(0.1).translate(0, 0.043, 0.01);
  hat.add(new THREE.Mesh(mergeGeometries([crown, ball([0.013, 0.007, 0.013], [0, 0.163, 0.022])]), cap));
  hat.add(new THREE.Mesh(createBrim(), brim));
  // At the nape, below the cap.
  hat.add(new THREE.Mesh(ball([0.092, 0.07, 0.07], [0, -0.012, 0.052]), cloth(0x4a2c1b)));
  hat.scale.copy(CAP_SIZE);

  // The lenses curve around the face, and hide the eyes from all but the sharpest looks.
  const { aside, up, ahead } = EYES;
  const lenses = [-1, 1].map((side) => ball([0.03, 0.019, 0.01], [side * (aside + 0.002), up, -ahead - 0.024], side * -0.3));
  const arms = [-1, 1].map((side) =>
    new THREE.BoxGeometry(0.004, 0.008, 0.1).rotateY(side * 0.1).translate(side * 0.07, up + 0.006, -0.055),
  );
  const bridge = new THREE.BoxGeometry(0.02, 0.006, 0.006).translate(0, up + 0.006, -ahead - 0.03);
  const glasses = new THREE.MeshStandardMaterial({ color: 0x15202b, roughness: 0.25 });
  // The model's head has only sockets.
  const eyes = [-1, 1].map((side) => new THREE.SphereGeometry(0.012, 12, 8).translate(side * aside, up, -ahead));

  const gear = new THREE.Group();
  gear.add(hat, new THREE.Mesh(mergeGeometries([...lenses, ...arms, bridge]), glasses));
  gear.add(new THREE.Mesh(mergeGeometries(eyes), cloth(0xe9e2d8)));
  // It is drawn looking along -z, and the model looks along +z.
  gear.rotation.y = Math.PI;
  gear.position.copy(MIDDLE);
  return {
    gear,
    dress({ main, accent }: SailColours) {
      cap.color.set(main);
      brim.color.set(accent);
    },
  };
}
