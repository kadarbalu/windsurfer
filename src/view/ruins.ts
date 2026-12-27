import * as THREE from 'three';
import { island, type Point } from '../cruise/island';
import { createRandom } from '../random';
import { facing, isLevel, put, type Site } from './placing';
import { shade } from './shapes';

const MARBLE = [0xcdbb98, 0xf6ead0] as const;
/** In metres. */
const COLUMN_HEIGHT = 7;
/** Columns along the long and the short side, and the metres from one to the next. */
const LONG = 7;
const SHORT = 4;
const GAP = 3.4;

const box = (width: number, height: number, depth: number, x: number, y: number, z: number) =>
  shade(new THREE.BoxGeometry(width, height, depth).translate(x, y + height / 2, z), ...MARBLE);

/** A column of this height. Only a whole one still carries its capital. */
function createColumn(x: number, z: number, height: number) {
  const top = 0.72 - 0.17 * (height / COLUMN_HEIGHT);
  const shaft = shade(new THREE.CylinderGeometry(top, 0.72, height, 9).translate(x, height / 2, z), ...MARBLE);
  if (height < COLUMN_HEIGHT) return [shaft];
  return [shaft, box(1.5, 0.35, 1.5, x, height, z)];
}

/** An ancient temple above the cliffs: a stepped floor, columns whole and broken, and fallen pieces around it. */
export function createRuins(at: Point): { shapes: THREE.BufferGeometry[]; site: Site } {
  const random = createRandom(53);
  const [width, depth] = [(LONG - 1) * GAP, (SHORT - 1) * GAP];
  const building = [
    // The lowest step goes deep, because the ground slopes.
    box(width + 5, 5, depth + 5, 0, -5, 0),
    box(width + 3.8, 0.45, depth + 3.8, 0, 0, 0),
    box(width + 2.6, 0.45, depth + 2.6, 0, 0.45, 0),
  ];
  const floor = 0.9;
  const temple: THREE.BufferGeometry[] = [];
  for (let i = 0; i < LONG; i++) {
    for (let k = 0; k < SHORT; k++) {
      if (i > 0 && i < LONG - 1 && k > 0 && k < SHORT - 1) continue;
      // The western end still stands. Towards the east more and more has fallen.
      const whole = i < 3 || (k === SHORT - 1 && i < 5);
      const height = whole ? COLUMN_HEIGHT : random() < 0.75 ? 1 + random() * 3.5 : 0;
      if (height > 0) temple.push(...createColumn((i - (LONG - 1) / 2) * GAP, (k - (SHORT - 1) / 2) * GAP, height));
    }
  }
  const beamHeight = COLUMN_HEIGHT + 0.35;
  temple.push(
    box(GAP * 4 + 1.4, 1, 1.3, -GAP, beamHeight, depth / 2),
    box(GAP * 2 + 1.4, 1, 1.3, -GAP * 2, beamHeight, -depth / 2),
    box(1.3, 1, depth - 1.3, -width / 2, beamHeight, 0),
  );
  // What is left of the gable over the standing end.
  const gable = new THREE.Shape();
  gable.moveTo(-depth / 2 - 0.7, 0).lineTo(depth / 2 + 0.7, 0).lineTo(depth / 2 - 1.8, 0.9).lineTo(0.6, 2.2).lineTo(-0.4, 1.7);
  const front = new THREE.ExtrudeGeometry(gable, { depth: 0.9, bevelEnabled: false });
  temple.push(shade(front.rotateY(-Math.PI / 2).translate(-width / 2 + 0.45, beamHeight + 1, 0), ...MARBLE));
  building.push(...temple.map((part) => part.translate(0, floor, 0)));

  const turn = facing(at, island.nearestCoast(at.x, at.z).point);
  const ground = island.elevationAt(at.x, at.z) + 0.4;
  const shapes = [...put(building, at, ground, turn)];
  // Drums of fallen columns lie in the grass, away from the cliff's edge.
  for (let i = 0; i < 18; i++) {
    const angle = random() * Math.PI * 2;
    const spot = { x: at.x + Math.cos(angle) * (15 + random() * 5), z: at.z + Math.sin(angle) * (10 + random() * 3) };
    if (!isLevel(spot)) continue;
    const drum = new THREE.CylinderGeometry(0.66, 0.7, 1 + random() * 1.6, 9).rotateZ(random() < 0.7 ? Math.PI / 2 : 0.15);
    shapes.push(...put([shade(drum, ...MARBLE)], spot, island.elevationAt(spot.x, spot.z) + 0.4, random() * Math.PI));
  }
  return { shapes, site: { ...at, room: 17 } };
}
