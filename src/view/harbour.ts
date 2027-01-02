import * as THREE from 'three';
import { island } from '../cruise/island';
import { createBoat, type BoatStyle } from './boats';
import { createHarbourGear } from './harbourGear';
import { MASONRY } from './masonry';
import { inlandOfSouthCoast, put } from './placing';
import { createStonework, PAVED } from './quay';
import { createPainted, shade } from './shapes';

const LAMP_HEIGHT = 3.6;
const IRON = 0x2f3a42;

const HULLS = [
  { hull: 0xf7f1e3, trim: 0x2f77b5 },
  { hull: 0x2f7fb0, trim: 0xf7f1e3 },
  { hull: 0xf7f1e3, trim: 0xc9503c },
  { hull: 0xd9a036, trim: 0x2f5f8a },
  { hull: 0x3f9488, trim: 0xf7f1e3 },
  { hull: 0xc9503c, trim: 0xf7f1e3 },
];

/** From the foot to the top, in metres from the middle and above the paving. */
const BOLLARD = [[0.23, 0], [0.23, 0.05], [0.14, 0.09], [0.12, 0.34], [0.2, 0.43], [0.2, 0.5], [0.12, 0.55], [0, 0.56]].map(
  ([out, up]) => new THREE.Vector2(out, up),
);

/** Iron posts for tying up boats, on the quay's edge. */
const createBollard = (x: number, y: number, z: number) =>
  shade(new THREE.LatheGeometry(BOLLARD, 12).translate(x, y, z), IRON);

/** The harbour below the village: quay, piers, lamps, moored boats and what lies beside them. */
export function createHarbour() {
  const { quay, piers, boats } = island;
  const gear = createHarbourGear();
  const fittings = [...gear.shapes];

  const lamps: THREE.Vector3Like[] = [];
  const addLamp = (x: number, z: number, ground: number) => {
    fittings.push(shade(new THREE.CylinderGeometry(0.05, 0.09, LAMP_HEIGHT, 6).translate(x, ground + LAMP_HEIGHT / 2, z), IRON));
    lamps.push({ x, y: ground + LAMP_HEIGHT + 0.15, z });
  };
  for (let x = quay.west + 24; x < quay.east - 10; x += 16) {
    const { z } = inlandOfSouthCoast(x, 2.2);
    addLamp(x, z, PAVED);
    const edge = inlandOfSouthCoast(x + 8, 1);
    fittings.push(createBollard(edge.x, PAVED, edge.z));
  }
  for (const { to } of piers) addLamp(to.x, to.z, PAVED);

  boats.forEach(({ x, z, heading, length, halfWidth }, i) => {
    const style: BoatStyle = { length, halfWidth, kind: 'fishing', ...HULLS[i % HULLS.length]! };
    fittings.push(...put(createBoat(style), { x, z }, 0, -heading));
  });
  const stonework = new THREE.Mesh(createStonework(), MASONRY);
  stonework.castShadow = stonework.receiveShadow = true;
  // Just above the paving and the coping, so that light can lie on them.
  return { parts: [stonework, createPainted(fittings), gear.netting], materials: [MASONRY, gear.netting.material], lamps, pavingHeight: PAVED + 0.07 };
}
