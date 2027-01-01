import { island, type Point } from '../cruise/island';
import { createRandom, type Random } from '../random';
import { BOULDERS, createStoneMaterial } from './boulders';
import type { LandSurface } from './landSurface';
import { createBush, createCypress, createOlive, createParasol, createPine } from './plants';
import { plantAlong, type Spot } from './scattering';
import { isLevel, type Site } from './placing';
import { terracesAt } from './terraces';
import { createUndergrowth } from './undergrowth';
import { villageAt } from './village';

interface Area {
  readonly west: number;
  readonly east: number;
  readonly north: number;
  readonly south: number;
  /** Metres from a point on land to the edge of what plants grow on, or below zero off it. */
  readonly inlandAt: (x: number, z: number) => number;
}

// Piers don't count, so nothing grows on them.
const insideCoast = (x: number, z: number) => -island.nearestCoast(x, z).distance;

/** The sheltered side with the hills, and the open side north of it. */
const SHELTERED: Area = { west: -880, east: 890, north: -110, south: 260, inlandAt: insideCoast };
const OPEN: Area = { west: -880, east: 890, north: -245, south: -110, inlandAt: insideCoast };
const ISLETS: Area = {
  west: Math.min(...island.islets.map(({ x, radius }) => x - radius)),
  east: Math.max(...island.islets.map(({ x, radius }) => x + radius)),
  north: Math.min(...island.islets.map(({ z, radius }) => z - radius)),
  south: Math.max(...island.islets.map(({ z, radius }) => z + radius)),
  inlandAt: (x, z) => -island.nearestLand(x, z).distance,
};
/** Rock faces steeper than this, in metres up for each metre inland, stay bare. */
const TOO_STEEP = 1.3;
/** Around the pine coves the woods close in. */
const COVES = [{ x: -495, z: 76, reach: 95 }, { x: -760, z: 5, reach: 85 }];

/** Boulders on the island lie less than this many metres from the water. */
const BOULDERS_WITHIN = 5;
/** Boulders are this many times as large as the sizes below, unless they would reach beyond the shoreline. */
const BOULDER_REACH = 1.35;
/** How far every boulder stays from the shoreline, in metres. */
const OFF_SHORELINE = 0.1;

/** No boulder would come to rest on ground whose `up` rises less than this, where 1 is level. */
const LEAST_LEVEL_TO_REST = 0.72;

const isNear = (x: number, z: number, place: Point, reach: number) => Math.hypot(x - place.x, z - place.z) < reach;

type SizeAt = (x: number, y: number, z: number, inland: number) => number;

/** Tries evenly spread spots over an area, at most `reach` metres from its edge, and keeps those that `sizeAt` gives a size. */
function scatter(random: Random, area: Area, spacing: number, sizeAt: SizeAt, reach = Infinity) {
  const spots: Spot[] = [];
  for (let gridX = area.west; gridX < area.east; gridX += spacing) {
    for (let gridZ = area.north; gridZ < area.south; gridZ += spacing) {
      const x = gridX + random() * spacing;
      const z = gridZ + random() * spacing;
      const inland = area.inlandAt(x, z);
      if (inland <= 0 || inland >= reach) continue;
      const y = island.elevationAt(x, z);
      const size = sizeAt(x, y, z, inland);
      if (size > 0) spots.push({ x, y, z, size });
    }
  }
  return spots;
}

/** Sets boulders into the ground where it is drawn, leaning as it does, and keeps them off the sites given. */
function setInGround(spots: readonly Spot[], surface: LandSurface, sites: readonly Site[]) {
  return spots.flatMap(({ x, z, size }): Spot[] => {
    const footing = surface.footingAt(x, z);
    const inland = -island.nearestLand(x, z).distance;
    const reach = Math.min(size * BOULDER_REACH, inland - OFF_SHORELINE);
    if (!footing || footing.up.y < LEAST_LEVEL_TO_REST || villageAt(x, z, inland) > 0.3) return [];
    if (sites.some((site) => isNear(x, z, site, site.room + reach))) return [];
    const bed = surface.bedAt(footing, reach);
    return bed ? [bed] : [];
  });
}

/**
 * Everything that grows or lies on the island and its islets, around the buildings and among the olive trees given,
 * and where the pines stand. The rowing boats lie on the sand.
 */
export function createPlanting(surface: LandSurface, buildings: readonly Site[], boats: readonly Site[], olives: readonly Spot[]) {
  const random = createRandom(11);
  const beach = island.landmarks.find(({ name }) => name === 'Sandy beach')!;
  const isBeach = (x: number, y: number) => Math.abs(x - beach.x) < 110 && y < 3;
  const isCove = (x: number, z: number) => COVES.some((cove) => isNear(x, z, cove, cove.reach));
  // Woods come and go in broad patches.
  const woods = (x: number, z: number) =>
    isCove(x, z)
      ? 1.15
      : 0.5 + 0.3 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.027) + 0.25 * Math.sin(x * 0.047 + z * 0.039);
  /** How freely wild plants grow: hardly in the village, and not on the terraces, rock faces or beside buildings. */
  const wild = (x: number, y: number, z: number, inland: number) => {
    if (terracesAt(x, z, y) > 0.3 || y > inland * TOO_STEEP) return 0;
    if (buildings.some((building) => isNear(x, z, building, building.room))) return 0;
    return villageAt(x, z, inland) < 0.3 ? 1 : 0.3;
  };
  const isPaved = (x: number, z: number, inland: number) =>
    x > island.quay.west && x < island.quay.east && z > 0 && inland < island.quay.depth + island.quay.slope;

  const pineAt: SizeAt = (x, y, z, inland) =>
    inland > (isCove(x, z) ? 8 : 14) && y > 1.2 && !isBeach(x, y) && !isPaved(x, z, inland) &&
    random() < woods(x, z) * 0.75 * wild(x, y, z, inland)
      ? 0.75 + random() * 0.6
      : 0;
  const pines = scatter(random, SHELTERED, 11, pineAt);
  // More pines in the coves, down to the sand.
  const covePines = scatter(random, SHELTERED, 9, (x, y, z, inland) =>
    isCove(x, z) && inland > 9 && y > 1.6 && random() < 0.6 ? 0.6 + random() * 0.6 : 0,
  );
  const cypressAt: SizeAt = (x, y, z, inland) =>
    inland > 22 && y > 3 && y < 45 && random() < 0.22 * wild(x, y, z, inland) ? 0.8 + random() * 0.5 : 0;
  const cypresses = scatter(random, SHELTERED, 24, cypressAt);
  const bushAt: SizeAt = (x, y, z, inland) =>
    inland > 7 && y > 1.6 && !isBeach(x, y - 0.6) && !isPaved(x, z, inland) &&
    random() < (0.75 - woods(x, z) * 0.35) * wild(x, y, z, inland)
      ? 0.6 + random() * 0.9
      : 0;
  const bushes = scatter(random, SHELTERED, 5.5, bushAt);
  // Boulders lie on land, close enough to the edge to break up the shoreline.
  const boulderAt: SizeAt = (x, y, z, inland) =>
    inland > 1.2 && y < 3 && !isBeach(x, y - 1) && !isPaved(x, z, inland) &&
    random() < (isCove(x, z) ? 0.16 : 0.42)
      ? 0.5 + random() * Math.min(1, inland * 0.35)
      : 0;
  const boulders = scatter(random, SHELTERED, 3.2, boulderAt, BOULDERS_WITHIN);

  const parasols = Array.from({ length: 9 }, (_, i) => {
    const x = beach.x - 62 + i * 14 + random() * 5;
    let z = 260;
    while (island.nearestShore(x, z).distance > -11 - random() * 4) z -= 0.5;
    return { x, y: island.elevationAt(x, z), z, size: 1 };
  });

  // The wind keeps the open side's plants low and its woods thin.
  const windy = createRandom(12);
  const thinned = (sizeAt: SizeAt, left: number): SizeAt => (...spot) => (windy() < left ? sizeAt(...spot) * 0.75 : 0);
  pines.push(...scatter(windy, OPEN, 13, thinned(pineAt, 0.6)));
  cypresses.push(...scatter(windy, OPEN, 20, thinned(cypressAt, 1)));
  bushes.push(...scatter(windy, OPEN, 6, thinned(bushAt, 0.9)));
  boulders.push(...scatter(windy, OPEN, 3.2, boulderAt, BOULDERS_WITHIN));

  // Pines on the islets' level tops, bushes further down and boulders at the water.
  const isletPineAt: SizeAt = (x, y, z) => (y > 6 && isLevel({ x, z }) && windy() < 0.6 ? 0.45 + windy() * 0.3 : 0);
  const isletBushAt: SizeAt = (_x, y, _z, inland) => (inland > 4 && y > 2.5 && windy() < 0.6 ? 0.5 + windy() * 0.6 : 0);
  const isletBoulderAt: SizeAt = (_x, y, _z, inland) => (inland > 1 && y < 2 && windy() < 0.5 ? 0.5 + windy() * 0.7 : 0);
  pines.push(...scatter(windy, ISLETS, 5, isletPineAt));
  bushes.push(...scatter(windy, ISLETS, 3.5, isletBushAt));
  boulders.push(...scatter(windy, ISLETS, 3.2, isletBoulderAt));

  const settled = setInGround(boulders, surface, boats);
  const sites = [...buildings, ...boats];
  const undergrowth = createUndergrowth(
    surface,
    ({ x, y, z, inland }) =>
      isBeach(x, y) || isPaved(x, z, inland) || villageAt(x, z, inland) > 0.05 || terracesAt(x, z, y) > 0.05 ||
      sites.some((site) => isNear(x, z, site, site.room)),
  );

  const share = <T>(all: readonly T[], part: number, parts: number) => all.filter((_, i) => i % parts === part);
  const allPines = [...pines, ...covePines];
  const stone = createStoneMaterial();
  // The last number of each only has to differ, so that no two kinds share their shapes and turns.
  const pieces = [
    ...[0, 1].flatMap((i) => plantAlong(createPine, share(allPines, i, 2), 100 + i)),
    ...plantAlong(createCypress, cypresses, 200),
    ...plantAlong(createBush, bushes, 300),
    ...BOULDERS.flatMap((createBoulder, i) =>
      plantAlong(createBoulder, share(settled, i, BOULDERS.length), 400 + i, stone),
    ),
    ...plantAlong(createOlive, olives, 500),
    ...[0xe8503a, 0x2f8fb8, 0xf5c242].flatMap((towel, i) =>
      plantAlong(() => createParasol(towel), share(parasols, i, 3), 600 + i),
    ),
  ];
  return { pieces, pines: allPines, undergrowth, materials: [stone, ...undergrowth.materials] };
}
