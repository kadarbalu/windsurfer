import * as THREE from 'three';
import { island } from '../cruise/island';
import { createLump, createRandom, join, shade } from './shapes';

/** Where one plant, boulder or parasol stands. */
interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** 1 is the size the shape was made at. */
  readonly size: number;
}

/** The finished stretch: the sandy beach and the coast to either side of it. */
const STRETCH = { west: -430, east: 190, north: -110, south: 260 };

type Random = () => number;

/** A stone pine: a leaning trunk under a wide, flat crown. About 9 metres tall. */
function createPine(random: Random) {
  const lean = (random() - 0.5) * 1.6;
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 6.6, 6, 3).translate(0, 3.2, 0);
  const points = trunk.getAttribute('position');
  for (let i = 0; i < points.count; i++) points.setX(i, points.getX(i) + lean * (points.getY(i) / 6.6) ** 2);
  const crown = Array.from({ length: 4 }, (_, i) => {
    const angle = (i / 3) * Math.PI * 2 + random();
    const out = i === 3 ? 0 : 1.6 + random() * 0.6;
    const spread = i === 3 ? 2.6 : 1.9 + random() * 0.5;
    return shade(
      createLump(random, 0.13)
        .scale(spread, spread * 0.48, spread)
        .translate(lean + Math.cos(angle) * out, 6.9 + (i === 3 ? 0.65 : random() * 0.5), Math.sin(angle) * out),
      0x2f5a33,
      0x7ba548,
    );
  });
  return join(shade(trunk, 0x6d4a35, 0x9a6b49), ...crown);
}

/** A cypress: a tall, narrow flame. About 9 metres tall. */
function createCypress(random: Random) {
  const flame = createLump(random, 0.1, 2);
  const points = flame.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const up = (points.getY(i) + 1) / 2;
    const width = 1.25 * Math.max(0, 1 - up) ** 0.55 * (0.55 + up * 0.9);
    points.setXYZ(i, points.getX(i) * width, up * 8.6 + 0.4, points.getZ(i) * width);
  }
  return join(shade(flame, 0x27492f, 0x55803f));
}

/** A low clump of scrub, about 2 metres across. */
function createBush(random: Random) {
  const main = createLump(random, 0.18).scale(0.95, 0.62, 0.85).translate(-0.15, 0.32, 0);
  const side = createLump(random, 0.18, 0).scale(0.62, 0.48, 0.6).translate(0.72, 0.22, 0.25);
  return join(shade(main, 0x4b6b35, 0xa3b75a), shade(side, 0x4b6b35, 0xa3b75a));
}

/** A weathered boulder, about 2 metres across. */
function createBoulder(random: Random) {
  return join(shade(createLump(random, 0.24).scale(1, 0.72, 0.9), 0x8d7b60, 0xf0e2c6));
}

/** A straw parasol with a towel in its shade. */
function createParasol(towel: number) {
  const pole = shade(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6).translate(0, 1.25, 0), 0x8a6440, 0x8a6440);
  const roof = shade(new THREE.ConeGeometry(1.7, 0.8, 14, 1).translate(0, 2.55, 0), 0xb98d4c, 0xf0d08a);
  const cloth = shade(new THREE.BoxGeometry(0.9, 0.05, 1.9).translate(1.1, 0.12, 0.2), towel, towel);
  return join(pole, roof, cloth);
}

/** Tries evenly spread spots over the stretch and keeps those that `sizeAt` gives a size. */
function scatter(random: Random, spacing: number, sizeAt: (x: number, y: number, z: number, inland: number) => number) {
  const spots: Spot[] = [];
  for (let gridX = STRETCH.west; gridX < STRETCH.east; gridX += spacing) {
    for (let gridZ = STRETCH.north; gridZ < STRETCH.south; gridZ += spacing) {
      const x = gridX + random() * spacing;
      const z = gridZ + random() * spacing;
      // The coast alone counts, so nothing grows on a pier.
      const inland = -island.nearestCoast(x, z).distance;
      if (inland <= 0) continue;
      const y = island.elevationAt(x, z);
      const size = sizeAt(x, y, z, inland);
      if (size > 0) spots.push({ x, y, z, size });
    }
  }
  return spots;
}

const PAINTED = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });

/** Draws many copies of a shape at once, each turned and tinted a little differently. */
function copyTo(shape: THREE.BufferGeometry, spots: readonly Spot[], random: Random) {
  const copies = new THREE.InstancedMesh(shape, PAINTED, spots.length);
  const place = new THREE.Object3D();
  const tint = new THREE.Color();
  spots.forEach(({ x, y, z, size }, i) => {
    place.position.set(x, y - 0.1, z);
    place.rotation.y = random() * Math.PI * 2;
    place.scale.setScalar(size);
    place.updateMatrix();
    copies.setMatrixAt(i, place.matrix);
    copies.setColorAt(i, tint.setRGB(0.88 + random() * 0.24, 0.9 + random() * 0.18, 0.85 + random() * 0.2));
  });
  copies.castShadow = copies.receiveShadow = true;
  return copies;
}

/** Everything that grows or stands on the finished stretch of coast. */
export function createPlanting() {
  const random = createRandom(11);
  const beach = island.landmarks.find(({ name }) => name === 'Sandy beach')!;
  const isBeach = (x: number, y: number) => Math.abs(x - beach.x) < 110 && y < 3;
  // Woods come and go in broad patches.
  const woods = (x: number, z: number) =>
    0.5 + 0.3 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.027) + 0.25 * Math.sin(x * 0.047 + z * 0.039);
  // Planting thins out towards the ends of the stretch, so it has no visible edge.
  const fade = (x: number) => Math.min(1, (x - STRETCH.west) / 90, (STRETCH.east - x) / 90);

  const pines = scatter(random, 11, (x, y, z, inland) =>
    inland > 14 && !isBeach(x, y) && random() < woods(x, z) * 0.75 * fade(x) ? 0.75 + random() * 0.6 : 0,
  );
  const cypresses = scatter(random, 24, (x, y, _z, inland) =>
    inland > 22 && y > 3 && y < 45 && random() < 0.22 * fade(x) ? 0.8 + random() * 0.5 : 0,
  );
  const bushes = scatter(random, 5.5, (x, y, z, inland) =>
    inland > 7 && !isBeach(x, y - 0.6) && random() < (0.75 - woods(x, z) * 0.35) * fade(x)
      ? 0.6 + random() * 0.9
      : 0,
  );
  // Boulders lie on land, close enough to the edge to break up the shoreline.
  const boulders = scatter(random, 3.2, (x, y, _z, inland) =>
    inland < 5 && inland > 1.2 && !isBeach(x, y - 1) && random() < 0.42 ? 0.5 + random() * Math.min(1, inland * 0.35) : 0,
  );
  const parasols = Array.from({ length: 9 }, (_, i) => {
    const x = beach.x - 62 + i * 14 + random() * 5;
    let z = 260;
    while (island.nearestShore(x, z).distance > -11 - random() * 4) z -= 0.5;
    return { x, y: island.elevationAt(x, z), z, size: 1 };
  });

  const share = <T>(all: readonly T[], part: number, parts: number) => all.filter((_, i) => i % parts === part);
  // Neighbours are drawn together, one shape for each piece of coast, so whatever is out of view costs nothing.
  const PIECES = 6;
  const pieceWidth = (STRETCH.east - STRETCH.west) / PIECES;
  const plantAlong = (shapeOf: (random: Random) => THREE.BufferGeometry, spots: readonly Spot[]) =>
    Array.from({ length: PIECES }, (_, piece) => {
      const from = STRETCH.west + piece * pieceWidth;
      return copyTo(shapeOf(random), spots.filter(({ x }) => x >= from && x < from + pieceWidth), random);
    });
  return [
    ...[0, 1].flatMap((i) => plantAlong(createPine, share(pines, i, 2))),
    ...plantAlong(createCypress, cypresses),
    ...plantAlong(createBush, bushes),
    ...plantAlong(createBoulder, boulders),
    ...[0xe8503a, 0x2f8fb8, 0xf5c242].map((towel, i) => copyTo(createParasol(towel), share(parasols, i, 3), random)),
  ];
}
