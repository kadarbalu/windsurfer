import * as THREE from 'three';
import { island, type Pier, type Point } from '../cruise/island';
import { createRandom, type Random } from '../random';
import { LAID } from './masonry';
import { inlandOfSouthCoast } from './placing';

/** The height of the paving, on the quay and the piers alike. */
export const PAVED = island.quay.height + 0.1;
/** How far stonework goes on below the water's surface. */
const BELOW_WATER = 1.2;
/** The large stones along the edge: how far they stand above the paving, and how high and deep they are, in metres. */
const COPING = { above: 0.035, height: 0.27, depth: 0.58 };
/** Nothing comes nearer than this to the shoreline that stops the rig, because a longboard's nose nearly reaches it. */
const CLEAR_OF_SHORELINE = 0.012;
/** How far the wall stands back below the coping, and at the water, which reaches up to the shoreline. */
const WALL_BACK = { top: 0.05, foot: CLEAR_OF_SHORELINE };
/** Metres between the points that the quay's edge is drawn through. */
const COLUMN = 1;
/** How finely the edges are searched for where one runs into another, in metres. */
const SEARCHED = 0.05;
/** How far a wall goes on inside another one that it meets, in metres. */
const INTO_CORNER = 0.1;

/** The edge of something paved, with water or lower ground in front of it. */
interface Edge {
  readonly length: number;
  /** The place so many metres along the edge and in from it. */
  at(along: number, inland: number): Point;
}

type Corner = readonly [x: number, y: number, z: number];

const UP: Corner = [0, 1, 0];
/** The colour that stands for a place all in the joint between two stones. */
const MORTAR: Corner = [0, 0, 0];

/** Collects four-cornered faces with their normals, places in the masonry and colours, which only coping stones need. */
function createFaces() {
  const [positions, normals, colours, laid] = [[], [], [], []] as [number[], number[], number[], number[]];
  return {
    /** The corners go round the face, either way. It is turned to the side its normals point to. */
    add(corners: readonly Corner[], itsNormals: readonly Corner[], itsLaid: readonly Corner[], itsColours?: readonly Corner[]) {
      const [a, b, c] = corners.map((corner) => new THREE.Vector3(...corner)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const faces = b.sub(a).cross(c.sub(a)).dot(new THREE.Vector3(...itsNormals[0]!).add(new THREE.Vector3(...itsNormals[2]!)));
      for (const i of faces > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
        positions.push(...corners[i]!);
        normals.push(...itsNormals[i]!);
        colours.push(...(itsColours?.[i] ?? UP));
        laid.push(...itsLaid[i]!);
      }
    },
    build() {
      const shape = new THREE.BufferGeometry();
      const attributes = { position: positions, normal: normals, color: colours, laid };
      for (const [name, values] of Object.entries(attributes)) shape.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
      return shape;
    },
  };
}
type Faces = ReturnType<typeof createFaces>;

/** An edge through some points, with what is paved on the left of its way or on the right. */
function createEdge(points: readonly Point[], paved: 'left' | 'right'): Edge {
  const side = paved === 'left' ? 1 : -1;
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(distances[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z));
  }
  const inwards = points.map((_, i) => {
    const [before, after] = [points[Math.max(i - 1, 0)]!, points[Math.min(i + 1, points.length - 1)]!];
    const length = Math.hypot(after.x - before.x, after.z - before.z);
    return { x: (side * (after.z - before.z)) / length, z: (-side * (after.x - before.x)) / length };
  });
  return {
    length: distances.at(-1)!,
    at(along, inland) {
      let i = 1;
      while (i < points.length - 1 && distances[i]! < along) i++;
      const share = (along - distances[i - 1]!) / (distances[i]! - distances[i - 1]!);
      const mix = (from: number, to: number) => from + (to - from) * share;
      const [a, b, inA, inB] = [points[i - 1]!, points[i]!, inwards[i - 1]!, inwards[i]!];
      return { x: mix(a.x + inA.x * inland, b.x + inB.x * inland), z: mix(a.z + inA.z * inland, b.z + inB.z * inland) };
    },
  };
}

/** The way all round a pier, along one side, round its end, back along the other and round its root. */
function createPierEdge({ from, to, halfWidth }: Pier): Edge {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const ahead = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
  const bend = Math.PI * halfWidth;
  return {
    length: 2 * (length + bend),
    at(along, inland) {
      const reach = halfWidth - inland;
      const back = along >= length + bend;
      const way = back ? along - length - bend : along;
      // Seen from above in the pier's own directions: on along its middle line, and aside from it.
      const angle = Math.max(0, way - length) / halfWidth;
      const on = Math.min(way, length) + reach * Math.sin(angle);
      const aside = reach * Math.cos(angle);
      const [u, v] = back ? [length - on, -aside] : [on, aside];
      return { x: from.x + ahead.x * u - ahead.z * v, z: from.z + ahead.z * u + ahead.x * v };
    },
  };
}

/** How far a place is inside a pier, or below zero outside it. */
function insidePier({ from, to, halfWidth }: Pier, { x, z }: Point) {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const share = Math.min(1, Math.max(0, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz)));
  return halfWidth - Math.hypot(x - from.x - dx * share, z - from.z - dz * share);
}

interface Stretch {
  readonly from: number;
  readonly to: number;
}

/** The stretches of an edge that nothing else covers. */
function openStretches(edge: Edge, isCovered: (place: Point) => boolean) {
  const stretches: Stretch[] = [];
  let from: number | undefined;
  const steps = Math.ceil(edge.length / SEARCHED);
  for (let i = 0; i <= steps; i++) {
    const along = (i / steps) * edge.length;
    const open = !isCovered(edge.at(along, 0));
    if (open) from ??= along;
    if (from !== undefined && (!open || i === steps)) {
      if (along - from > 0.3) stretches.push({ from, to: along });
      from = undefined;
    }
  }
  return stretches;
}

/** One coping stone with worn edges. What can't be seen of it, its back and its underside, is left out. */
function addCopingStone(faces: Faces, random: Random, edge: Edge, from: number, to: number) {
  const gap = 0.006 + random() * 0.006;
  const [start, length] = [from + gap, to - from - gap * 2];
  // Some are worn far more than others.
  const worn = 0.022 + 0.05 * random() ** 2;
  const depth = COPING.depth - random() * 0.06;
  const settled = (random() - 0.5) * 0.014;
  const [dipStart, dipEnd] = [random() * 0.01, random() * 0.01];
  const [backStart, backEnd] = [random() * 0.02, random() * 0.02];
  const tone = random();
  const [alongs, ins, ups] = [[0, worn, length - worn, length], [0, worn, depth], [0, COPING.height - worn, COPING.height]] as const;

  const corner = (i: number, j: number, k: number) => {
    const [u, v, h] = [alongs[i]!, ins[j]!, ups[k]!];
    // Edges are as round as a ball of the worn radius that is rolled along inside the stone.
    const out = [
      u - Math.min(Math.max(u, worn), length - worn),
      Math.min(0, v - worn),
      Math.max(0, h - COPING.height + worn),
    ] as const;
    const size = Math.hypot(...out) || 1;
    const normal = out.map((n) => n / size) as [number, number, number];
    const shrink = Math.min(1, worn / size) - 1;
    const [su, sv, sh] = [u + out[0] * shrink, v + out[1] * shrink, h + out[2] * shrink];
    const share = su / length;
    const back = CLEAR_OF_SHORELINE + backStart + (backEnd - backStart) * share;
    const { x, z } = edge.at(start + su, back + sv);
    const [near, far] = [edge.at(start + su, 0), edge.at(start + su, 1)];
    const inwards = { x: far.x - near.x, z: far.z - near.z };
    const ahead = aheadAt(edge, start + su);
    return {
      place: [x, PAVED + COPING.above - COPING.height + sh + settled - dipStart - (dipEnd - dipStart) * share, z],
      normal: [ahead.x * normal[0] + inwards.x * normal[1], normal[2], ahead.z * normal[0] + inwards.z * normal[1]],
      laid: [start + u, v - h, LAID.coping],
      colour: [tone, i === 0 || i === 3 ? 0 : worn, 0],
    } as { place: Corner; normal: Corner; laid: Corner; colour: Corner };
  };
  const add = (...corners: ReturnType<typeof corner>[]) =>
    faces.add(corners.map(({ place }) => place), corners.map(({ normal }) => normal), corners.map((c) => c.laid), corners.map(({ colour }) => colour));
  for (let i = 0; i < 3; i++) {
    for (let n = 0; n < 2; n++) {
      add(corner(i, n, 2), corner(i + 1, n, 2), corner(i + 1, n + 1, 2), corner(i, n + 1, 2));
      add(corner(i, 0, n), corner(i + 1, 0, n), corner(i + 1, 0, n + 1), corner(i, 0, n + 1));
    }
  }
  // Only as much of the ends as shows in the gap.
  for (const i of [0, 3]) add(corner(i, 0, 1), corner(i, 1, 1), corner(i, 1, 2), corner(i, 0, 2));
  for (const i of [0, 3]) add(corner(i, 1, 1), corner(i, 2, 1), corner(i, 2, 2), corner(i, 1, 2));
}

/** Which way an edge runs at a place, one metre long. */
function aheadAt(edge: Edge, along: number): Point {
  const [a, b] = [edge.at(Math.max(along - 0.01, 0), 0), edge.at(Math.min(along + 0.01, edge.length), 0)];
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
}

/** A wall down into the water with a row of large stones on it, from `copingFrom` on. */
function addWall(faces: Faces, random: Random, edge: Edge, { from, to }: Stretch, copingFrom: number) {
  // It goes on behind the coping, to close the gaps between the stones.
  const bed = PAVED + 0.004;
  const rows = [{ y: bed, back: WALL_BACK.top }, { y: 0, back: WALL_BACK.foot }, { y: -BELOW_WATER, back: WALL_BACK.foot }];
  const columns = Math.ceil((to - from) / 0.8);
  const column = (i: number) => {
    const along = from + ((to - from) * i) / columns;
    const [near, far] = [edge.at(along, 0), edge.at(along, 1)];
    const places = rows.map(({ y, back }) => {
      const { x, z } = edge.at(along, back);
      return [x, y, z] as Corner;
    });
    return { along, places, normal: [near.x - far.x, 0, near.z - far.z] as Corner };
  };
  for (let i = 0; i < columns; i++) {
    const [a, b] = [column(i), column(i + 1)];
    // The bed of mortar that the coping lies in.
    const [bedFrom, bedTo] = [Math.max(a.along, copingFrom), b.along];
    if (bedFrom < bedTo) {
      const corners = [[bedFrom, WALL_BACK.top], [bedTo, WALL_BACK.top], [bedTo, COPING.depth - 0.08], [bedFrom, COPING.depth - 0.08]] as const;
      const places = corners.map(([along, inland]) => edge.at(along, inland));
      faces.add(places.map(({ x, z }) => [x, bed, z]), corners.map(() => UP), corners.map((corner) => [...corner, LAID.coping]), corners.map(() => MORTAR));
    }
    for (let row = 0; row + 1 < rows.length; row++) {
      const corners = [[a, row], [b, row], [b, row + 1], [a, row + 1]] as const;
      faces.add(
        corners.map(([column, n]) => column.places[n]!),
        corners.map(([column]) => column.normal),
        corners.map(([{ along }, n]) => [along, rows[n]!.y, LAID.wall]),
      );
    }
  }
  const stones: number[] = [];
  for (let along = copingFrom; along < to; along += stones.at(-1)!) stones.push(0.75 + random() * 0.75);
  const stretch = (to - copingFrom) / stones.reduce((sum, length) => sum + length, 0);
  let along = copingFrom;
  for (const length of stones) addCopingStone(faces, random, edge, along, (along += length * stretch));
}

/** A paved strip between two lines. `laid` is where in the paving a point lies, in metres. */
function addPaving(faces: Faces, near: readonly Point[], far: readonly Point[], laid: (side: 0 | 1, i: number) => readonly [number, number]) {
  for (let i = 0; i + 1 < near.length; i++) {
    faces.add(
      [near[i]!, near[i + 1]!, far[i + 1]!, far[i]!].map(({ x, z }) => [x, PAVED, z]),
      [UP, UP, UP, UP],
      ([[0, i], [0, i + 1], [1, i + 1], [1, i]] as const).map(([side, n]) => [...laid(side, n), LAID.paving]),
    );
  }
}

/** The quay and the piers, built of stone. None of it reaches beyond the shoreline that stops the rig. */
export function createStonework() {
  const random = createRandom(72);
  const faces = createFaces();
  const { quay, piers } = island;
  // Short of the ends, where the level ground slopes back into the wild shore.
  const [west, east] = [quay.west + 5, quay.east - 7];
  const columns = Array.from({ length: Math.round((east - west) / COLUMN) + 1 }, (_, i) => west + i * COLUMN);
  const front = columns.map((x) => inlandOfSouthCoast(x, 0));
  const back = columns.map((x) => inlandOfSouthCoast(x, quay.depth));
  const isOnQuay = ({ x, z }: Point, within = 0) =>
    x > west + within && x < east - within && z > 0 && island.nearestCoast(x, z).distance < -within - 0.02;

  const frontEdge = createEdge(front, 'left');
  const edges: { edge: Edge; pier?: Pier; corner?: number }[] = [
    { edge: frontEdge },
    // The front's own coping lies on the corners. The shore runs at a slant there, so the sides begin a little in from it.
    { edge: createEdge([frontEdge.at(0, INTO_CORNER / 4), back[0]!], 'right'), corner: COPING.depth },
    { edge: createEdge([frontEdge.at(frontEdge.length, INTO_CORNER / 4), back.at(-1)!], 'left'), corner: COPING.depth },
    ...piers.map((pier) => ({ edge: createPierEdge(pier), pier })),
  ];
  for (const { edge, pier, corner = 0 } of edges) {
    const isCovered = (place: Point) =>
      piers.some((other) => other !== pier && insidePier(other, place) > 0.002) || (pier !== undefined && isOnQuay(place));
    for (const open of openStretches(edge, isCovered)) {
      // A little into what covers the rest, so that no gap stays in the corner.
      const stretch = { from: Math.max(0, open.from - INTO_CORNER), to: Math.min(edge.length, open.to + INTO_CORNER) };
      addWall(faces, random, edge, stretch, Math.max(stretch.from, corner));
    }
  }

  // The paving goes on below the coping, and shows in its gaps.
  const under = WALL_BACK.top;
  addPaving(faces, columns.map((_, i) => frontEdge.at(Math.min(i * COLUMN, frontEdge.length), under)), back, (side, i) => [i * COLUMN, side * quay.depth]);
  piers.forEach((pier, index) => {
    const { from, to, halfWidth } = pier;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const ahead = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
    const reach = halfWidth - under;
    const lanes = Array.from({ length: 17 }, (_, i) => -reach * Math.cos((i / 16) * Math.PI));
    const at = (on: number, aside: number) => ({ x: from.x + ahead.x * on - ahead.z * aside, z: from.z + ahead.z * on + ahead.x * aside });
    const bend = (aside: number) => Math.sqrt(Math.max(0, reach ** 2 - aside ** 2));
    // Each lane starts where what the pier comes from is paved already.
    const starts = lanes.map((aside) => {
      const isPaved = (place: Point) =>
        isOnQuay(place, COPING.depth) || piers.slice(0, index).some((other) => insidePier(other, place) > COPING.depth);
      let on = length;
      while (on > -bend(aside) && !isPaved(at(on, aside))) on -= SEARCHED * 10;
      while (isPaved(at(on + SEARCHED, aside))) on += SEARCHED;
      return Math.max(on, -bend(aside));
    });
    const ends = lanes.map((aside) => length + bend(aside));
    const line = (ons: number[]) => lanes.map((aside, i) => at(ons[i]!, aside));
    addPaving(faces, line(starts), line(ends), (side, i) => [(side ? ends : starts)[i]!, lanes[i]! + 20 * (index + 1)]);
  });
  return faces.build();
}
