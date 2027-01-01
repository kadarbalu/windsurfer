import * as THREE from 'three';
import { island } from '../cruise/island';
import { createBoat, type BoatStyle } from './boats';
import { inlandOfSouthCoast, put } from './placing';
import { createRibbon, shade } from './shapes';

const STONE = [0xa89a80, 0xd9cdb4] as const;
const COPING = 0xeee4cf;
const PAVING = 0xdccfb5;
/** How far stonework goes on below the water's surface. */
const BELOW_WATER = 1.2;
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

/** A stone pier with a paler edge and round ends, exactly over the pier that stops the rig. */
function createPier({ from, to, halfWidth, height }: (typeof island.piers)[number]) {
  const half = Math.hypot(to.x - from.x, to.z - from.z) / 2;
  /** A block with round ends, this far in from the pier's sides. */
  const block = (inset: number, low: number, high: number) => {
    const outline = new THREE.Shape();
    outline.absarc(0, half, halfWidth - inset, 0, Math.PI, false);
    outline.absarc(0, -half, halfWidth - inset, Math.PI, Math.PI * 2, false);
    return new THREE.ExtrudeGeometry(outline, { depth: high - low, bevelEnabled: false, curveSegments: 8 })
      .rotateX(-Math.PI / 2)
      .translate(0, low, 0);
  };
  const turn = Math.atan2(to.x - from.x, to.z - from.z);
  const parts = [
    shade(block(0, -BELOW_WATER, height - 0.2), ...STONE),
    shade(block(0, height - 0.2, height + 0.1), COPING),
    shade(block(0.5, height, height + 0.12), PAVING),
  ];
  return put(parts, { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }, 0, turn);
}

/** The paved waterfront. Its wall stands exactly on the shoreline that stops the rig. */
function createQuay() {
  const { west, east, depth, height } = island.quay;
  // Short of the ends, where the level ground slopes back into the wild shore.
  const columns = Array.from({ length: Math.floor((east - west - 10) / 2) }, (_, i) => west + 5 + i * 2);
  const line = (inland: number, y: number) => columns.map((x) => ({ ...inlandOfSouthCoast(x, inland), y }));
  const top = height + 0.1;
  return [
    shade(createRibbon(line(0, top - 0.3), line(0, -BELOW_WATER)), ...STONE),
    shade(createRibbon(line(0, top + 0.04), line(0, top - 0.3)), COPING),
    shade(createRibbon(line(0.6, top + 0.04), line(0, top + 0.04)), COPING),
    shade(createRibbon(line(depth, top), line(0.6, top)), PAVING),
    ...[0, columns.length - 1].flatMap((end) => {
      const across = (y: number) => [depth, 0].map((inland) => line(inland, y)[end]!);
      const [upper, lower] = [across(top), across(-BELOW_WATER)];
      // The western end is seen from the west and the eastern end from the east.
      return shade(end ? createRibbon(lower, upper) : createRibbon(upper, lower), ...STONE);
    }),
  ];
}

/** Iron posts for tying up boats, on the quay's edge. */
const createBollard = (x: number, y: number, z: number) =>
  shade(new THREE.CylinderGeometry(0.2, 0.15, 0.55, 7).translate(x, y + 0.27, z), IRON);

/** The harbour below the village: quay, piers, lamps and moored boats. */
export function createHarbour() {
  const { quay, piers, boats } = island;
  const stonework = [...createQuay(), ...piers.flatMap(createPier)];
  const fittings: THREE.BufferGeometry[] = [];

  const lamps: THREE.Vector3Like[] = [];
  const addLamp = (x: number, z: number, ground: number) => {
    fittings.push(shade(new THREE.CylinderGeometry(0.05, 0.09, LAMP_HEIGHT, 6).translate(x, ground + LAMP_HEIGHT / 2, z), IRON));
    lamps.push({ x, y: ground + LAMP_HEIGHT + 0.15, z });
  };
  for (let x = quay.west + 24; x < quay.east - 10; x += 16) {
    const { z } = inlandOfSouthCoast(x, 2.2);
    addLamp(x, z, quay.height);
    const edge = inlandOfSouthCoast(x + 8, 1);
    fittings.push(createBollard(edge.x, quay.height + 0.1, edge.z));
  }
  for (const { to, height } of piers) addLamp(to.x, to.z, height);

  boats.forEach(({ x, z, heading, length, halfWidth }, i) => {
    const style: BoatStyle = { length, halfWidth, kind: 'fishing', ...HULLS[i % HULLS.length]! };
    fittings.push(...put(createBoat(style), { x, z }, 0, -heading));
  });
  // Just above the highest paving, so that light can lie on it.
  return { stonework, fittings, lamps, pavingHeight: Math.max(quay.height, ...piers.map(({ height }) => height)) + 0.15 };
}
