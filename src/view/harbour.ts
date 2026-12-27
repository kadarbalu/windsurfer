import * as THREE from 'three';
import { island } from '../cruise/island';
import { createBoat, type BoatStyle } from './boats';
import { inlandOfSouthCoast } from './placing';
import { createRibbon, shade } from './shapes';

const STONE = [0xa89a80, 0xd9cdb4] as const;
const COPING = 0xeee4cf;
/** How far stonework goes on below the water's surface. */
const BELOW_WATER = 1.2;
const LAMP_HEIGHT = 3.6;

const HULLS = [
  { hull: 0xf7f1e3, trim: 0x2f77b5 },
  { hull: 0x2f7fb0, trim: 0xf7f1e3 },
  { hull: 0xf7f1e3, trim: 0xc9503c },
  { hull: 0xd9a036, trim: 0x2f5f8a },
  { hull: 0x3f9488, trim: 0xf7f1e3 },
  { hull: 0xc9503c, trim: 0xf7f1e3 },
];

/** A stone pier with a paler edge, just covering the pier of the island definition. */
function createPier({ from, to, halfWidth, height }: (typeof island.piers)[number]) {
  const length = Math.hypot(to.x - from.x, to.z - from.z) + halfWidth * 2;
  const block = (width: number, low: number, high: number, long: number, x = 0) =>
    new THREE.BoxGeometry(width, high - low, long).translate(x, (low + high) / 2, 0);
  const turn = Math.atan2(to.x - from.x, to.z - from.z);
  return [
    shade(block(halfWidth * 2, -BELOW_WATER, height, length), ...STONE),
    ...[-1, 1].map((side) => shade(block(0.45, height - 0.3, height + 0.14, length + 0.1, side * (halfWidth - 0.2)), COPING)),
  ].map((part) => part.rotateY(turn).translate((from.x + to.x) / 2, 0, (from.z + to.z) / 2));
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
    shade(createRibbon(line(depth, top), line(0.6, top)), 0xdccfb5),
  ];
}

/** Iron posts for tying up boats, on the quay's edge. */
const createBollard = (x: number, y: number, z: number) =>
  shade(new THREE.CylinderGeometry(0.2, 0.15, 0.55, 7).translate(x, y + 0.27, z), 0x2f3a42);

/** The harbour below the village: quay, piers, lamps and moored boats. */
export function createHarbour() {
  const { quay, piers, boats } = island;
  const shapes = [...createQuay(), ...piers.flatMap(createPier)];

  // The first pier joins the quay near its western end and the last near its eastern end.
  const lamps: THREE.Vector3Like[] = [];
  const addLamp = (x: number, z: number, ground: number) => {
    shapes.push(shade(new THREE.CylinderGeometry(0.05, 0.09, LAMP_HEIGHT, 6).translate(x, ground + LAMP_HEIGHT / 2, z), 0x2f3a42));
    lamps.push({ x, y: ground + LAMP_HEIGHT + 0.15, z });
  };
  for (let x = quay.west + 24; x < quay.east - 10; x += 16) {
    const { z } = inlandOfSouthCoast(x, 2.2);
    addLamp(x, z, quay.height);
    const edge = inlandOfSouthCoast(x + 8, 1);
    shapes.push(createBollard(edge.x, quay.height + 0.1, edge.z));
  }
  for (const { to, height } of piers) addLamp(to.x, to.z, height);

  boats.forEach(({ x, z, heading, length, halfWidth }, i) => {
    const style: BoatStyle = { length, halfWidth, kind: 'fishing', ...HULLS[i % HULLS.length]! };
    shapes.push(...createBoat(style).map((part) => part.rotateY(-heading).translate(x, 0, z)));
  });
  return { shapes, lamps };
}
