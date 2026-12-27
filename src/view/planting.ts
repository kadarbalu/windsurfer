import { island, type Point } from '../cruise/island';
import { createRandom, type Random } from '../random';
import {
  createBoulder, createBush, createCypress, createOlive, createParasol, createPine,
} from './plants';
import { plantAlong, type Spot } from './scattering';
import { terracesAt } from './terraces';
import { villageAt } from './village';

/** The finished coast: the whole sheltered side and both ends of the island. */
const STRETCH = { west: -880, east: 890, north: -110, south: 260 };
/** Around the pine coves the woods close in. */
const COVES = [{ x: -495, z: 76, reach: 95 }, { x: -760, z: 5, reach: 85 }];
/** Plants keep this many metres from the middle of a building. */
const BUILDING_ROOM = 7.5;

const isNear = (x: number, z: number, place: Point, reach: number) => Math.hypot(x - place.x, z - place.z) < reach;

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

/** Everything that grows or lies on the finished coast, around the buildings and among the olive trees given. */
export function createPlanting(buildings: readonly Point[], olives: readonly Spot[]) {
  const random = createRandom(11);
  const beach = island.landmarks.find(({ name }) => name === 'Sandy beach')!;
  const isBeach = (x: number, y: number) => Math.abs(x - beach.x) < 110 && y < 3;
  const isCove = (x: number, z: number) => COVES.some((cove) => isNear(x, z, cove, cove.reach));
  // Woods come and go in broad patches.
  const woods = (x: number, z: number) =>
    isCove(x, z)
      ? 1.15
      : 0.5 + 0.3 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.027) + 0.25 * Math.sin(x * 0.047 + z * 0.039);
  /** How freely wild plants grow: less towards the unfinished open side, and hardly in the village and on the terraces. */
  const wild = (x: number, y: number, z: number, inland: number) => {
    const open = Math.min(1, (z - STRETCH.north) / 60);
    if (terracesAt(x, z, y) > 0.3) return 0;
    if (villageAt(x, z, inland) < 0.3) return open;
    return buildings.some((building) => isNear(x, z, building, BUILDING_ROOM)) ? 0 : 0.3;
  };
  const isPaved = (x: number, z: number, inland: number) =>
    x > island.quay.west && x < island.quay.east && z > 0 && inland < island.quay.depth + island.quay.slope;

  const pines = scatter(random, 11, (x, y, z, inland) =>
    inland > (isCove(x, z) ? 8 : 14) && y > 1.2 && !isBeach(x, y) && !isPaved(x, z, inland) &&
    random() < woods(x, z) * 0.75 * wild(x, y, z, inland)
      ? 0.75 + random() * 0.6
      : 0,
  );
  // More pines in the coves, down to the sand.
  const covePines = scatter(random, 9, (x, y, z, inland) =>
    isCove(x, z) && inland > 9 && y > 1.6 && random() < 0.6 ? 0.6 + random() * 0.6 : 0,
  );
  const cypresses = scatter(random, 24, (x, y, z, inland) =>
    inland > 22 && y > 3 && y < 45 && random() < 0.22 * wild(x, y, z, inland) ? 0.8 + random() * 0.5 : 0,
  );
  const bushes = scatter(random, 5.5, (x, y, z, inland) =>
    inland > 7 && y > 1.6 && !isBeach(x, y - 0.6) && !isPaved(x, z, inland) &&
    random() < (0.75 - woods(x, z) * 0.35) * wild(x, y, z, inland)
      ? 0.6 + random() * 0.9
      : 0,
  );
  // Boulders lie on land, close enough to the edge to break up the shoreline.
  const boulders = scatter(random, 3.2, (x, y, z, inland) =>
    inland < 5 && inland > 1.2 && z > STRETCH.north + 20 && !isBeach(x, y - 1) && !isPaved(x, z, inland) &&
    random() < (isCove(x, z) ? 0.16 : 0.42)
      ? 0.5 + random() * Math.min(1, inland * 0.35)
      : 0,
  );
  const parasols = Array.from({ length: 9 }, (_, i) => {
    const x = beach.x - 62 + i * 14 + random() * 5;
    let z = 260;
    while (island.nearestShore(x, z).distance > -11 - random() * 4) z -= 0.5;
    return { x, y: island.elevationAt(x, z), z, size: 1 };
  });

  const share = <T>(all: readonly T[], part: number, parts: number) => all.filter((_, i) => i % parts === part);
  // The last number of each only has to differ, so that no two kinds share their shapes and turns.
  return [
    ...[0, 1].flatMap((i) => plantAlong(createPine, share([...pines, ...covePines], i, 2), 100 + i)),
    ...plantAlong(createCypress, cypresses, 200),
    ...plantAlong(createBush, bushes, 300),
    ...plantAlong(createBoulder, boulders, 400),
    ...plantAlong(createOlive, olives, 500),
    ...[0xe8503a, 0x2f8fb8, 0xf5c242].flatMap((towel, i) =>
      plantAlong(() => createParasol(towel), share(parasols, i, 3), 600 + i),
    ),
  ];
}
