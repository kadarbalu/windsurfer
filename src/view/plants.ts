import * as THREE from 'three';
import type { Random } from '../random';
import { createLump, join, shade } from './shapes';

/** How finely a plant is modelled: `far` ones stand hundreds of metres away. */
export type Detail = 'near' | 'far';

/** Fewer faces on lumps that are seen from far away. */
const lumpDetail = (detail: Detail) => (detail === 'near' ? 1 : 0);

/** A stone pine: a leaning trunk under a wide, flat crown. About 9 metres tall. */
export function createPine(random: Random, detail: Detail) {
  const lean = (random() - 0.5) * 1.6;
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 6.6, detail === 'near' ? 6 : 3, detail === 'near' ? 3 : 1, detail === 'far').translate(0, 3.2, 0);
  const points = trunk.getAttribute('position');
  for (let i = 0; i < points.count; i++) points.setX(i, points.getX(i) + lean * (points.getY(i) / 6.6) ** 2);
  const crown = Array.from({ length: 4 }, (_, i) => {
    const angle = (i / 3) * Math.PI * 2 + random();
    const out = i === 3 ? 0 : 1.6 + random() * 0.6;
    const spread = i === 3 ? 2.6 : 1.9 + random() * 0.5;
    return shade(
      createLump(random, 0.13, lumpDetail(detail))
        .scale(spread, spread * 0.48, spread)
        .translate(lean + Math.cos(angle) * out, 6.9 + (i === 3 ? 0.65 : random() * 0.5), Math.sin(angle) * out),
      0x2f5a33,
      0x7ba548,
    );
  });
  return join(shade(trunk, 0x6d4a35, 0x9a6b49), ...crown);
}

/** A cypress: a tall, narrow flame. About 9 metres tall. */
export function createCypress(random: Random, detail: Detail) {
  const flame = createLump(random, 0.1, lumpDetail(detail) + 1);
  const points = flame.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const up = (points.getY(i) + 1) / 2;
    const width = 1.25 * Math.max(0, 1 - up) ** 0.55 * (0.55 + up * 0.9);
    points.setXYZ(i, points.getX(i) * width, up * 8.6 + 0.4, points.getZ(i) * width);
  }
  return join(shade(flame, 0x27492f, 0x55803f));
}

/** An olive tree: a short, thick trunk that forks under round, silvery crowns. About 5 metres tall. */
export function createOlive(random: Random, detail: Detail) {
  const sides = detail === 'near' ? 5 : 3;
  const trunk = new THREE.CylinderGeometry(0.22, 0.42, 1.7, sides, 1, true).translate(0, 0.8, 0);
  const crowns = [0, 1, 2].map((i) => {
    const angle = (i / 3) * Math.PI * 2 + random();
    const spread = 1.35 + random() * 0.4;
    return shade(
      createLump(random, 0.16, lumpDetail(detail))
        .scale(spread, spread * 0.82, spread)
        .translate(Math.cos(angle) * 1.05, 2.9 + random() * 0.8, Math.sin(angle) * 1.05),
      0x5c7050,
      0xb9c79b,
    );
  });
  const forks = detail === 'far' ? [] : [0, 2.2].map((angle) =>
    shade(
      new THREE.CylinderGeometry(0.1, 0.2, 1.5, 4, 1, true).rotateZ(0.6).translate(-0.4, 2, 0).rotateY(angle),
      0x6b5a48,
      0x8d7a62,
    ),
  );
  return join(shade(trunk, 0x6b5a48, 0x8d7a62), ...forks, ...crowns);
}

/** A bougainvillea in flower against a wall, about 2 metres tall. */
export function createBougainvillea(random: Random) {
  const lumps = [0, 1, 2].map((i) =>
    shade(createLump(random, 0.2).scale(0.75, 0.65, 0.5).translate((i - 1) * 0.55, 0.55 + i * 0.6, 0), 0x8f2c63, 0xe0569b),
  );
  return join(...lumps);
}

/** A low clump of scrub, about 2 metres across. */
export function createBush(random: Random, detail: Detail) {
  const main = createLump(random, 0.18, lumpDetail(detail)).scale(0.95, 0.62, 0.85).translate(-0.15, 0.32, 0);
  if (detail === 'far') return join(shade(main, 0x4b6b35, 0xa3b75a));
  const side = createLump(random, 0.18, 0).scale(0.62, 0.48, 0.6).translate(0.72, 0.22, 0.25);
  return join(shade(main, 0x4b6b35, 0xa3b75a), shade(side, 0x4b6b35, 0xa3b75a));
}

/** A weathered boulder, about 2 metres across. */
export function createBoulder(random: Random, detail: Detail) {
  return join(shade(createLump(random, 0.24, lumpDetail(detail)).scale(1, 0.72, 0.9), 0x8d7b60, 0xf0e2c6));
}

/** A straw parasol with a towel in its shade. */
export function createParasol(towel: number) {
  const pole = shade(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6).translate(0, 1.25, 0), 0x8a6440, 0x8a6440);
  const roof = shade(new THREE.ConeGeometry(1.7, 0.8, 14, 1).translate(0, 2.55, 0), 0xb98d4c, 0xf0d08a);
  const cloth = shade(new THREE.BoxGeometry(0.9, 0.05, 1.9).translate(1.1, 0.12, 0.2), towel, towel);
  return join(pole, roof, cloth);
}

