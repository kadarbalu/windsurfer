import { clamp, smooth } from '../angles';

/** Metres: x grows eastwards, z grows southwards. The prevailing wind comes from the north. */
export interface Point {
  readonly x: number;
  readonly z: number;
}

export interface Landmark extends Point {
  readonly name: string;
}

export interface NearestShore {
  /** Metres to the shoreline: positive on water, negative on land. */
  readonly distance: number;
  /** The closest point of the shoreline. */
  readonly point: Point;
}

/**
 * The coastline: it runs east along the
 * sheltered south side, round the eastern end, west along the open north side and back.
 * The island is long across the wind, so only its short ends have to be sailed upwind.
 */
const COAST_CORNERS: ReadonlyArray<readonly [x: number, z: number]> = [
  // Sheltered side: a pine cove, the sandy beach, the harbour bay and the olive terraces.
  [-800, 94], [-690, 162], [-600, 191], [-560, 149], [-520, 102], [-470, 98], [-440, 157],
  [-400, 200], [-300, 208], [-200, 174], [-120, 166], [-40, 178], [40, 195], [130, 197],
  [200, 200], [270, 214], [340, 214], [400, 230], [500, 225], [620, 200], [740, 157],
  // Eastern end.
  [840, 94], [890, 26], [880, -42], [810, -102],
  // Open side: the arch headland, the cliffs, the ruins and the lighthouse point.
  [735, -145], [650, -212], [555, -178], [440, -186], [320, -200], [180, -217], [50, -200],
  [-60, -183], [-220, -180], [-350, -184], [-450, -210], [-550, -178], [-650, -196], [-740, -225],
  // Western end, with its own pine cove.
  [-800, -140], [-830, -60], [-770, -17], [-780, 26], [-850, 51],
];

export interface Rock extends Point {
  readonly radius: number;
  readonly height: number;
}

/**
 * The sea arch spans from the headland to an outer pillar, and the rig sails between them. The pillar's height
 * is that of its solid core. The scenery draws the rock of the arch around it.
 */
const ARCH = {
  headland: { x: 651, z: -203 },
  pillar: { x: 655, z: -262, radius: 14, height: 12 },
};

const ISLETS: readonly Rock[] = [
  // Three islets, each a large rock with smaller ones against it.
  { x: 985, z: -45, radius: 22, height: 16 },
  { x: 1002, z: -62, radius: 13, height: 7 },
  { x: 1000, z: -27, radius: 11, height: 5 },
  { x: 1035, z: 35, radius: 16, height: 11 },
  { x: 1046, z: 46, radius: 10, height: 5 },
  { x: 965, z: 75, radius: 12, height: 7 },
  { x: 974, z: 84, radius: 8, height: 3 },
];

export interface Pier {
  readonly from: Point;
  readonly to: Point;
  readonly halfWidth: number;
  readonly height: number;
}

const PIERS: readonly Pier[] = [
  { from: { x: 178, z: 194 }, to: { x: 210, z: 262 }, halfWidth: 3, height: 1.5 },
  { from: { x: 210, z: 262 }, to: { x: 255, z: 270 }, halfWidth: 3, height: 1.5 },
  { from: { x: 330, z: 206 }, to: { x: 330, z: 256 }, halfWidth: 2, height: 1.5 },
];

/**
 * The paved front of the village: level ground, `depth` metres wide, that drops straight
 * into the harbour. Over `slope` more metres it passes into the wild ground behind it.
 */
const QUAY = { west: 172, east: 346, depth: 9, height: 1.45, slope: 6 };

export interface Boat extends Point {
  /** Where the bow points, in radians clockwise from north. */
  readonly heading: number;
  readonly length: number;
  readonly halfWidth: number;
}

/** A boat moored alongside a pier, `along` metres from its start, on its left or right side. */
function moor(pier: Pier, along: number, side: 'left' | 'right'): Boat {
  const [length, halfWidth, gap] = [6.4, 1.2, 0.35];
  const heading = Math.atan2(pier.to.x - pier.from.x, pier.from.z - pier.to.z);
  const aside = (pier.halfWidth + gap + halfWidth) * (side === 'right' ? 1 : -1);
  return {
    x: pier.from.x + Math.sin(heading) * along + Math.cos(heading) * aside,
    z: pier.from.z - Math.cos(heading) * along + Math.sin(heading) * aside,
    heading,
    length,
    halfWidth,
  };
}

const BOATS: readonly Boat[] = [
  moor(PIERS[0]!, 34, 'left'),
  moor(PIERS[0]!, 45, 'left'),
  moor(PIERS[0]!, 63, 'left'),
  moor(PIERS[1]!, 26, 'left'),
  moor(PIERS[2]!, 24, 'right'),
  moor(PIERS[2]!, 40, 'right'),
];

/** A sailboat at anchor, its bow roughly into the prevailing wind, `off` radians to the right of it. */
const anchor = (x: number, z: number, off: number): Boat => ({ x, z, heading: off, length: 10.5, halfWidth: 1.7 });

const SAILBOATS: readonly Boat[] = [
  // Off the sandy beach.
  anchor(-62, 214, 0.1),
  anchor(-18, 312, -0.06),
  anchor(-238, 212, -0.12),
  // By the harbour and below the olive terraces.
  anchor(386, 254, 0.08),
  anchor(610, 274, -0.1),
  // In and before the pine coves.
  anchor(-526, 160, 0.14),
  anchor(-470, 176, 0.02),
  anchor(-826, -18, -0.05),
];

const LANDMARKS: readonly Landmark[] = [
  { name: 'Sandy beach', x: -130, z: 157 },
  { name: 'Village', x: 270, z: 192 },
  { name: 'Olive terraces', x: 650, z: 160 },
  { name: 'Islets', x: 985, z: -45 },
  { name: 'Sea arch', ...ARCH.headland },
  { name: 'Limestone cliffs', x: 200, z: -200 },
  { name: 'Ruins', x: -455, z: -192 },
  { name: 'Lighthouse', x: -742, z: -205 },
  { name: 'West cove', x: -745, z: 0 },
  { name: 'Pine cove', x: -495, z: 76 },
];

/** Where a cruise starts: just off the sandy beach, heading along the coast towards the village. */
const START = { x: -150, z: 250, heading: Math.PI / 2 };

/** A smooth closed curve through the corners (Catmull-Rom). */
function smoothClosedCurve(corners: typeof COAST_CORNERS, stepsPerCorner: number): Point[] {
  return corners.flatMap((_, i) => {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => corners[(i + k + corners.length) % corners.length]!);
    return Array.from({ length: stepsPerCorner }, (_, step) => {
      const t = step / stepsPerCorner;
      const along = (axis: 0 | 1) =>
        0.5 *
        (2 * b![axis] +
          (c![axis] - a![axis]) * t +
          (2 * a![axis] - 5 * b![axis] + 4 * c![axis] - d![axis]) * t ** 2 +
          (3 * b![axis] - a![axis] - 3 * c![axis] + d![axis]) * t ** 3);
      return { x: along(0), z: along(1) };
    });
  });
}

function nearestOnSegment(x: number, z: number, from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const t = clamp(((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return { x: from.x + dx * t, z: from.z + dz * t };
}

const COAST = smoothClosedCurve(COAST_CORNERS, 8);

/** The coast's straight pieces, laid out flat because the simulation searches them on every step. */
const PIECES = Float64Array.from(
  COAST.flatMap((to, i) => {
    const from = COAST.at(i - 1)!;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    return [from.x, from.z, dx, dz, dx * dx + dz * dz];
  }),
);

function nearestCoast(x: number, z: number): NearestShore {
  let inside = false;
  let closest = Infinity;
  let pointX = 0;
  let pointZ = 0;
  for (let i = 0; i < PIECES.length; i += 5) {
    const fromX = PIECES[i]!;
    const fromZ = PIECES[i + 1]!;
    const dx = PIECES[i + 2]!;
    const dz = PIECES[i + 3]!;
    // Counts how often a line going east from here crosses the coast.
    if (fromZ > z !== fromZ + dz > z && x < fromX + (dx * (z - fromZ)) / dz) inside = !inside;
    let t = ((x - fromX) * dx + (z - fromZ) * dz) / PIECES[i + 4]!;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const nearX = fromX + dx * t;
    const nearZ = fromZ + dz * t;
    const squared = (nearX - x) ** 2 + (nearZ - z) ** 2;
    if (squared < closest) {
      closest = squared;
      pointX = nearX;
      pointZ = nearZ;
    }
  }
  return { distance: Math.sqrt(closest) * (inside ? -1 : 1), point: { x: pointX, z: pointZ } };
}

/** The shore of a round shape, or of a pier when `spine` is the nearest point of its middle line. */
function nearestRound(x: number, z: number, spine: Point, radius: number): NearestShore {
  const away = Math.hypot(x - spine.x, z - spine.z);
  const [nx, nz] = away > 1e-6 ? [(x - spine.x) / away, (z - spine.z) / away] : [0, 1];
  return { distance: away - radius, point: { x: spine.x + nx * radius, z: spine.z + nz * radius } };
}

const nearestRock = (x: number, z: number, rock: Rock) => nearestRound(x, z, rock, rock.radius);
const nearestPier = (x: number, z: number, pier: Pier) =>
  nearestRound(x, z, nearestOnSegment(x, z, pier.from, pier.to), pier.halfWidth);

const closer = (a: NearestShore, b: NearestShore) => (b.distance < a.distance ? b : a);

const ROCKS = [ARCH.pillar, ...ISLETS];

function nearestGround(x: number, z: number, coast = nearestCoast(x, z)): NearestShore {
  let nearest = coast;
  for (const rock of ROCKS) {
    // Most places are too far east or west of a rock for it to matter, and this is asked for the whole island at the start.
    if (Math.abs(x - rock.x) - rock.radius < nearest.distance) nearest = closer(nearest, nearestRock(x, z, rock));
  }
  return nearest;
}

function nearestLand(x: number, z: number, coast = nearestCoast(x, z)): NearestShore {
  let nearest = nearestGround(x, z, coast);
  for (const pier of PIERS) nearest = closer(nearest, nearestPier(x, z, pier));
  return nearest;
}

/** Each boat's middle line, from which its sides are half its width away. */
const KEELS = [...BOATS, ...SAILBOATS].map(({ x, z, heading, length, halfWidth }) => {
  const reach = length / 2 - halfWidth;
  const end = (way: number) => ({ x: x + Math.sin(heading) * reach * way, z: z - Math.cos(heading) * reach * way });
  return { from: end(-1), to: end(1), halfWidth };
});

const nearestBoat = (x: number, z: number): NearestShore =>
  KEELS.map(({ from, to, halfWidth }) => nearestRound(x, z, nearestOnSegment(x, z, from, to), halfWidth)).reduce(closer);

const nearestShore = (x: number, z: number) => closer(nearestLand(x, z), nearestBoat(x, z));

/** 1 at a place, falling smoothly to 0 around it. */
const near = (x: number, z: number, place: Point, reachX: number, reachZ = reachX) =>
  Math.exp(-(((x - place.x) / reachX) ** 2) - ((z - place.z) / reachZ) ** 2);

/** Places where the land's edge is low and sandy, and how far that reaches. */
const LOW_SHORES = [
  { x: -130, z: 166, reach: 130 },
  { x: 260, z: 205, reach: 120 },
  { x: -495, z: 98, reach: 38 },
  { x: -772, z: 4, reach: 36 },
];

/** Height of the land's edge: low at the beach, village and coves, high along the open side. */
function shoreHeight(x: number, z: number) {
  const high =
    5 + 38 * near(x, z, { x: 260, z: -205 }, 330, 110) + 16 * near(x, z, { x: -500, z: -212 }, 330, 100) +
    // The headland that carries the arch.
    12 * near(x, z, { x: 650, z: -215 }, 90, 60);
  const low = Math.max(...LOW_SHORES.map((shore) => near(x, z, shore, shore.reach)));
  return 0.8 + high * (1 - low);
}

/** Unevenness of rock faces, from -1 to 1: buttresses and gullies some 20 to 50 metres apart. */
const cragginess = (x: number, z: number) =>
  0.55 * Math.sin(x * 0.31 + z * 0.12) + 0.45 * Math.sin(x * 0.13 - z * 0.05 + 1.7);

function landHeight(x: number, z: number, inland: number) {
  // High shores are cliffs: steeper, with an uneven face and a clifftop that rises and dips.
  const shore = shoreHeight(x, z);
  const cliff = smooth((shore - 9) / 8);
  const edge = shore * (1 + 0.22 * cliff * Math.sin(x * 0.027 + 0.8));
  const upFace = smooth((inland * (1 + 0.5 * cliff * cragginess(x, z))) / (14 - 5 * cliff));
  const hills =
    6 +
    110 * near(x, z, { x: 120, z: -30 }, 330, 130) +
    70 * near(x, z, { x: -470, z: -30 }, 230, 120) +
    // The hill that carries the olive terraces.
    40 * near(x, z, { x: 650, z: 10 }, 150, 100);
  const deepInland = smooth(inland / 125);
  const wild = Math.max(edge * upFace * (1 - deepInland) + hills * deepInland, inland * 0.05);
  const onQuay =
    smooth((x - QUAY.west) / 8) * smooth((QUAY.east - x) / 8) * (1 - smooth((inland - QUAY.depth) / QUAY.slope));
  return wild + (QUAY.height - wild) * onQuay;
}

function waterDepth(x: number, z: number, offshore: number) {
  const slope = 0.3 - 0.24 * near(x, z, { x: -100, z: 215 }, 320, 200);
  return 40 * (1 - Math.exp((-slope * offshore) / 40));
}

/** Metres above the sea for land, below zero for the sea bed. */
function elevationAt(x: number, z: number): number {
  const coast = nearestCoast(x, z);
  const offshore = nearestLand(x, z, coast).distance;
  if (offshore >= 0) return -waterDepth(x, z, offshore);
  let height = 0;
  if (coast.distance < 0) height = landHeight(x, z, -coast.distance);
  for (const rock of ROCKS) {
    if (Math.abs(x - rock.x) >= rock.radius) continue;
    const inside = -nearestRock(x, z, rock).distance;
    if (inside > 0) height = Math.max(height, rock.height * smooth(inside / (rock.radius * 0.6)) * (1 + 0.25 * cragginess(x * 1.6, z * 1.6)));
  }
  for (const pier of PIERS) {
    if (nearestPier(x, z, pier).distance < 0) height = Math.max(height, pier.height);
  }
  return height;
}

/** The one description of the land, used both for what stops the rig and for what the player sees. */
export const island = {
  start: START,
  landmarks: LANDMARKS,
  piers: PIERS,
  quay: QUAY,
  /** The boats moored in the harbour. */
  boats: BOATS,
  /** The sailboats at anchor off the beach, the harbour and the coves. */
  sailboats: SAILBOATS,
  arch: ARCH,
  islets: ISLETS,
  /** The box that holds all the land. */
  bounds: { west: -880, east: 1060, north: -285, south: 280 },
  /** The nearest edge of anything that stops the rig, boats included. */
  nearestShore,
  /** Like `nearestShore`, but for land alone, without the boats. */
  nearestLand: (x: number, z: number) => nearestLand(x, z),
  /** Like `nearestLand`, but without the piers, which stand in the water. */
  nearestGround: (x: number, z: number) => nearestGround(x, z),
  /** Like `nearestShore`, but for the boats alone. */
  nearestBoat,
  /** Like `nearestLand`, but for the main island alone, without piers, islets and the arch's pillar. */
  nearestCoast,
  elevationAt,
};
