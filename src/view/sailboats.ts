import * as THREE from 'three';
import { degrees } from '../angles';
import type { CruiseState } from '../cruise/cruise';
import { island } from '../cruise/island';
import { swellAt } from '../cruise/swell';
import { createBoat, MAST_AT, MAST_TOP } from './boats';
import type { Daylight } from './daylight';
import { createHalos } from './lamplight';
import { createPainted } from './shapes';

const COLOURS = [
  { hull: 0xffffff, trim: 0x23518a },
  { hull: 0x274a72, trim: 0xf2ead8 },
  { hull: 0xffffff, trim: 0xb5432f },
  { hull: 0xf5ecd6, trim: 0x2f7a78 },
];
/** How far a boat at anchor rocks from side to side, and how long that takes. */
const ROLL = degrees(2.2);
const ROLL_SECONDS = 4.6;

/** Sailboats lying at anchor, where the island definition says that they stop the rig. */
export function createSailboats(scene: THREE.Scene) {
  const boats = island.sailboats.map(({ x, z, heading, length, halfWidth }, i) => {
    const boat = createPainted(createBoat({ length, halfWidth, kind: 'sailing', ...COLOURS[i % COLOURS.length]! }));
    boat.position.set(x, 0, z);
    // First the heading, then the rocking about the boat's own middle line.
    boat.rotation.set(0, -heading, 0, 'YXZ');
    return boat;
  });
  const lights = createHalos(boats.map(({ position }) => position), 4);
  const places = lights.geometry.getAttribute('position');
  const top = new THREE.Vector3();
  scene.add(...boats, lights);

  return {
    update({ time }: CruiseState, { lampsOn }: Daylight) {
      boats.forEach((boat, i) => {
        const turn = (time / ROLL_SECONDS) * Math.PI * 2 + i * 1.7;
        boat.position.y = swellAt(boat.position.x, boat.position.z, time).height + 0.03 * Math.sin(turn * 0.7);
        boat.rotation.z = ROLL * Math.sin(turn) * (0.65 + 0.35 * Math.sin(turn * 0.13));
        boat.rotation.x = ROLL * 0.3 * Math.sin(turn * 0.83 + 1);
        boat.updateMatrix();
        // An anchor light burns at the top of the mast.
        top.set(0, MAST_TOP + 0.1, MAST_AT).applyMatrix4(boat.matrix);
        places.setXYZ(i, top.x, top.y, top.z);
      });
      places.needsUpdate = true;
      lights.material.opacity = lampsOn;
      lights.visible = lampsOn > 0;
    },
  };
}
