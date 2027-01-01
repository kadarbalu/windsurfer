import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from '../angles';
import type { BoardDesign } from './boards';
import { createSheet, steps } from './sheet';
import { DECK } from './tackSteps';

const PAD_THICKNESS = 0.008;
/** How high the board itself is, below the pad. */
const BELOW_PAD = DECK - PAD_THICKNESS;
/** How much thinner the tips are, as a share of the thickness. */
const THINNER_NOSE = 0.6;
const THINNER_TAIL = 0.45;
/** Where the board gets thinner towards the tail. */
const TAPERS_FROM = 0.45;
/** How high up its side the board is widest, as a share of its thickness. */
const WIDEST = 0.48;
/** How many points round each edge, from the deck to the widest place, and from there to the bottom. */
const ROUND = 7;

/** How high the deck and the bottom are at a distance behind the middle of the rig. */
function heightsAlong({ outline: { nose, tail }, scoop, thickness }: BoardDesign) {
  const ahead = (z: number) => clamp((scoop.from - z) / (scoop.from - nose), 0, 1) ** 2;
  const behind = (z: number) => clamp((z - TAPERS_FROM) / (tail - TAPERS_FROM), 0, 1) ** 2;
  const top = (z: number) => BELOW_PAD + scoop.height * ahead(z);
  return { top, bottom: (z: number) => top(z) - thickness * (1 - THINNER_NOSE * ahead(z) - THINNER_TAIL * behind(z)) };
}

/** The board's body. Its `aInside` is how far each point is from the edge, in metres, and negative underneath. */
export function createBoardBody(design: BoardDesign) {
  const { outline, rails } = design;
  const { edge, tail } = outline;
  const { top, bottom } = heightsAlong(design);
  const fromEdge = (x: number, z: number) => Math.sqrt(Math.min(...edge.map((at) => (at.x - x) ** 2 + (at.y - z) ** 2)));
  const turns = steps(-Math.PI / 2, Math.PI / 2, ROUND * 2);

  const insides: number[][][] = [];
  /** Across the right half at each point of the edge: from the middle of the bottom, round the edge, to the middle of the deck. */
  const rows = edge.map((at, i) => {
    const along = edge[Math.min(i + 1, edge.length - 1)]!.clone().sub(edge[Math.max(i - 1, 0)]!);
    // At the tips the two halves meet, so there the edge runs straight across.
    if (i === 0 || i === edge.length - 1) along.y = 0;
    const inwards = new THREE.Vector2(-along.y, along.x).normalize();
    const under = THREE.MathUtils.lerp(rails.under, rails.underTail, THREE.MathUtils.smoothstep(at.y, 0.3, tail - 0.1));
    const around = turns.map((turn) => {
      const inset = (turn < 0 ? under : rails.over) * (1 - Math.cos(turn));
      const x = Math.max(at.x + inwards.x * inset, 0);
      const z = at.y + inwards.y * inset;
      const up = turn < 0 ? WIDEST * (1 + Math.sin(turn)) : WIDEST + (1 - WIDEST) * Math.sin(turn);
      return new THREE.Vector3(x, THREE.MathUtils.lerp(bottom(z), top(z), up), z);
    });
    const row = [around[0]!.clone().setX(0), ...around, around.at(-1)!.clone().setX(0)];
    insides.push(row.map(({ x, z }, j) => [(j <= ROUND ? -1 : 1) * fromEdge(x, z)]));
    return row;
  });
  const right = createSheet(rows, { extra: { aInside: insides } });
  const left = createSheet(
    rows.map((row) => row.map(({ x, y, z }) => new THREE.Vector3(-x, y, z)).reverse()),
    { extra: { aInside: insides.map((row) => [...row].reverse()) } },
  );
  for (const half of [right, left]) {
    // Where the halves meet they face the same way, so that no crease shows.
    const [points, normals] = [half.getAttribute('position'), half.getAttribute('normal')];
    const normal = new THREE.Vector3();
    for (let i = 0; i < points.count; i++) {
      if (Math.abs(points.getX(i)) > 1e-6) continue;
      normal.fromBufferAttribute(normals, i).setX(0).normalize();
      normals.setXYZ(i, normal.x, normal.y, normal.z);
    }
  }
  return mergeGeometries([right, left]);
}

/** The soft pad on the deck. It follows the board's outline, with round corners. */
export function createPad({ outline, pad }: BoardDesign) {
  const corner = 0.07;
  const bevel = 0.003;
  /** It reaches a little into the board, which is no longer flat this near the edge. */
  const sunk = 0.004;
  // Close together where the corners are round.
  const places = [
    ...steps(0, 1, 8).map((share) => pad.from + corner * share ** 2),
    ...steps(pad.from + corner, pad.to - corner, 40).slice(1, -1),
    ...steps(1, 0, 8).map((share) => pad.to - corner * share ** 2),
  ];
  const right = places.map((z) => {
    const toEnd = Math.min(1, Math.min(z - pad.from, pad.to - z) / corner);
    return new THREE.Vector2(outline.halfWidth(z) - pad.inset - corner * (1 - Math.sqrt(1 - (1 - toEnd) ** 2)), -z);
  });
  const shape = new THREE.Shape([...right, ...right.map(({ x, y }) => new THREE.Vector2(-x, y)).reverse()]);
  return new THREE.ExtrudeGeometry(shape, {
    depth: PAD_THICKNESS + sunk - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, BELOW_PAD - sunk + bevel, 0);
}

/** The fin below the tail: curved backwards, and thicker in front than behind. */
export function createFin(design: BoardDesign) {
  const { from, depth, length, sweep } = design.fin;
  const thickness = 0.09;
  const root = heightsAlong(design).bottom(from) + 0.02;
  const rows = steps(0, 1, 20).map((share) => {
    // Rows closer together towards the round tip.
    const down = 1 - (1 - share) ** 2;
    const chord = length * (1 - 0.45 * down) * Math.sqrt(1 - down ** 5) + 0.001;
    const front = from + sweep * down ** 1.7 + 0.25 * length * down ** 5;
    return steps(0, Math.PI * 2, 24).slice(0, -1).map((turn) => {
      const back = (1 - Math.cos(turn)) / 2;
      const aside = Math.sin(turn) * (1 - back) ** 0.5 * chord * thickness;
      return new THREE.Vector3(aside, root - (depth + 0.02) * down, front + back * chord);
    });
  });
  return createSheet(rows, { ring: true });
}
