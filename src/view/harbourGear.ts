import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { island } from '../cruise/island';
import { createRandom, type Random } from '../random';
import { put } from './placing';
import { PAVED } from './quay';
import { shade } from './shapes';

const IRON = [0x39342f, 0x5d4a3a] as const;
const ROPE = [0xa98f62, 0xdcc79c] as const;
const BARE_WOOD = [0x8d7350, 0xbca27a] as const;
const BLUE_WOOD = [0x3f7f93, 0x6aa9b4] as const;
const NETS = { teal: 0x1f6a66, rust: 0x7d3718 };
const FLOATS = 0xe8a23a;
/** How far apart a net's threads are, and how thick they look, in metres. Real ones are finer, but wouldn't show. */
const MESH = { across: 0.07, thread: 0.017 };

/** Colours the corners of a shape one by one. */
function tint(shape: THREE.BufferGeometry, colourAt: (i: number) => THREE.Color) {
  const colours = new Float32Array(shape.getAttribute('position').count * 3);
  for (let i = 0; i < colours.length / 3; i++) colourAt(i).toArray(colours, i * 3);
  shape.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return shape;
}

/** A rope along some points, in metres. */
function createRope(points: readonly THREE.Vector3[], pieces: number, thickness = 0.021) {
  const around = 5;
  const rope = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...points]), pieces, thickness, around);
  const colours = ROPE.map((hex) => new THREE.Color(hex));
  // Its strands wind round it.
  return tint(rope, (i) => colours[(Math.floor(i / (around + 1)) + (i % (around + 1))) % 3 ? 1 : 0]!);
}

/** A rope laid down in rings, its end leading off to one side. */
function createCoil(random: Random) {
  const points: THREE.Vector3[] = [];
  const rings = 7;
  for (let i = 0; i <= rings * 9; i++) {
    const turn = (i / 9) * Math.PI * 2;
    const ring = i / 9;
    // Three layers, the upper ones narrower.
    const layer = Math.floor((ring / rings) * 2.99);
    const reach = 0.33 - 0.045 * (ring % 2.34) - 0.02 * layer + (random() - 0.5) * 0.014;
    points.push(new THREE.Vector3(Math.cos(turn) * reach, 0.025 + layer * 0.04, Math.sin(turn) * reach));
  }
  return createRope(points, rings * 14);
}

/** An iron ring, lying where it has fallen over beside the bolt that holds it in the coping. */
function createMooringRing() {
  return [
    shade(new THREE.BoxGeometry(0.2, 0.014, 0.12).translate(0, 0.007, -0.1), ...IRON),
    shade(new THREE.TorusGeometry(0.035, 0.014, 5, 8).rotateY(Math.PI / 2).translate(0, 0.03, -0.1), ...IRON),
    shade(new THREE.TorusGeometry(0.1, 0.016, 6, 16).rotateX(Math.PI / 2 - 0.12).translate(0, 0.03, 0.01), ...IRON),
  ];
}

/** A fish crate of boards, 0.62 metres long. */
function createCrate(random: Random, wood: readonly [number, number]) {
  const [length, width, height] = [0.62, 0.42, 0.3];
  const board = (size: readonly [number, number, number], x: number, y: number, z: number) => {
    const weathered = 0.82 + random() * 0.3;
    const [low, high] = wood.map((hex) => new THREE.Color(hex).multiplyScalar(weathered).getHex());
    return shade(new THREE.BoxGeometry(...size).translate(x, y, z), low!, high!);
  };
  const posts = [-1, 1].flatMap((x) => [-1, 1].map((z) => board([0.04, height, 0.04], x * (length / 2 - 0.036), height / 2, z * (width / 2 - 0.036))));
  const sides = [0.05, 0.15, 0.25].flatMap((y) => [
    ...[-1, 1].map((z) => board([length, 0.078, 0.016], 0, y, z * (width / 2 - 0.008))),
    ...[-1, 1].map((x) => board([0.016, 0.078, width - 0.034], x * (length / 2 - 0.008), y, 0)),
  ]);
  const floor = [-1.5, -0.5, 0.5, 1.5].map((z) => board([length - 0.034, 0.014, 0.088], 0, 0.03, z * 0.096));
  return [...posts, ...sides, ...floor];
}

interface Net {
  /** What is painted: the darker inside of a heap, and the floats along the net's edge. */
  readonly solid: THREE.BufferGeometry[];
  /** What is drawn as threads. Its `uv` are metres along and across the net. */
  readonly threads: THREE.BufferGeometry;
}

const createFloat = ({ x, y, z }: THREE.Vector3Like, turn: number) =>
  shade(new THREE.CapsuleGeometry(0.035, 0.06, 2, 6).rotateZ(Math.PI / 2).rotateY(turn).translate(x, y, z), FLOATS);

/** A net thrown down in a heap, with its floats on top. */
function createNetHeap(random: Random, hue: number, reach: number, height: number): Net {
  const start = random() * 6;
  const heap = (larger: number) => {
    const shape = new THREE.PlaneGeometry(2, 2, 22, 22);
    const points = shape.getAttribute('position');
    const uv = shape.getAttribute('uv');
    for (let i = 0; i < points.count; i++) {
      // A square pressed into a round heap.
      const [u, v] = [points.getX(i), points.getY(i)];
      const [x, z] = [u * Math.sqrt(1 - (v * v) / 2), v * Math.sqrt(1 - (u * u) / 2)];
      const out = Math.min(1, Math.hypot(x, z));
      const way = Math.atan2(z, x);
      const rim = 1 + 0.1 * Math.sin(way * 3 + start) + 0.07 * Math.sin(way * 7 + start * 2);
      // Folds run round it, slumped to one side.
      const folds = 0.16 * Math.sin(out * 9 + Math.sin(way * 2 + start) * 2.2) * (1 - out) + 0.07 * Math.sin(x * 9 + z * 5 + start);
      const y = Math.max(0, (1 - out ** 2.4) * (1 + folds) - 0.02) * height;
      points.setXYZ(i, x * reach * rim * larger, y + (larger - 1) * 0.35 * (out < 1 ? 1 : 0), z * reach * rim * 0.8 * larger);
      uv.setXY(i, x * reach * 2, z * reach * 2);
    }
    shape.index!.array.reverse();
    shape.computeVertexNormals();
    return shape;
  };
  const inside = heap(1);
  const points = inside.getAttribute('position');
  const floats = Array.from({ length: 7 }, (_, i) => {
    const way = start + i * 0.55;
    const away = reach * (0.35 + 0.3 * Math.sin(i * 0.9));
    const at = new THREE.Vector3(Math.cos(way) * away, 0, Math.sin(way) * away * 0.8);
    let nearest = Infinity;
    for (let n = 0; n < points.count; n++) {
      const gap = Math.hypot(points.getX(n) - at.x, points.getZ(n) - at.z);
      if (gap < nearest) [nearest, at.y] = [gap, points.getY(n) + 0.035];
    }
    return createFloat(at, way + 1.2);
  });
  const dark = new THREE.Color(hue).multiplyScalar(0.34).getHex();
  const darker = new THREE.Color(hue).multiplyScalar(0.6).getHex();
  return { solid: [shade(inside, dark, darker), ...floats], threads: shade(heap(1.035), hue) };
}

/** A net hung over a pole to dry, 2.8 metres wide. */
function createDryingNet(hue: number): Net {
  const [width, top] = [2.8, 1.75];
  const pole = (length: number) => new THREE.CylinderGeometry(0.032, 0.04, length, 6);
  const solid = [
    ...[-1, 1].map((side) => shade(pole(top + 0.15).translate(side * (width / 2 + 0.12), (top + 0.15) / 2, 0), ...BARE_WOOD)),
    shade(pole(width + 0.5).rotateZ(Math.PI / 2).translate(0, top, 0), ...BARE_WOOD),
  ];
  const sides = [-1, 1].map((side) => {
    const hung = new THREE.PlaneGeometry(1, 1, 28, 8);
    const points = hung.getAttribute('position');
    const uv = hung.getAttribute('uv');
    for (let i = 0; i < points.count; i++) {
      const [along, down] = [points.getX(i) + 0.5, 0.5 - points.getY(i)];
      const drop = (side > 0 ? 1.25 : 0.9) + 0.13 * Math.sin(along * 11 + side) + 0.08 * Math.sin(along * 23);
      const fold = Math.sin(along * 31 + side) * 0.035 + Math.sin(along * 13) * 0.03;
      points.setXYZ(i, (along - 0.5) * width, top + 0.045 - down * drop, side * (0.04 + 0.1 * down) + fold * down);
      uv.setXY(i, along * width * 1.25, down * drop);
    }
    for (let i = 0; i < 7 && side > 0; i++) {
      const n = points.count - 29 + i * 4 + 2;
      solid.push(createFloat({ x: points.getX(n), y: points.getY(n), z: points.getZ(n) }, 0));
    }
    hung.computeVertexNormals();
    return shade(hung, hue);
  });
  return { solid, threads: mergeGeometries(sides) };
}

/** Threads crossing each other, with nothing in between. */
function createNetting() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, alphaToCoverage: true });
  material.defines = { ...material.defines, USE_UV: '' };
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      /* glsl */ `#include <color_fragment>
      vec2 along = vec2(vUv.x + vUv.y, vUv.x - vUv.y) / ${MESH.across.toFixed(4)};
      vec2 pixel = max(fwidth(along), 1e-4);
      vec2 away = abs(fract(along) - 0.5);
      float wide = ${(MESH.thread / MESH.across / 2).toFixed(4)};
      // A thread thinner than a pixel covers only part of it.
      vec2 cover = (1.0 - smoothstep(vec2(wide) - 0.5 * pixel, vec2(wide) + 0.5 * pixel, away));
      cover = mix(cover, vec2(2.0 * wide), smoothstep(0.5, 1.2, pixel));
      diffuseColor.a = 1.0 - (1.0 - cover.x) * (1.0 - cover.y);
      if (diffuseColor.a < 0.05) discard;`,
    );
  };
  material.customProgramCacheKey = () => 'netting';
  return material;
}

/** What lies on the piers beside the moored boats: mooring rings, ropes, crates and fishing nets. */
export function createHarbourGear() {
  const random = createRandom(41);
  const shapes: THREE.BufferGeometry[] = [];
  const threads: THREE.BufferGeometry[] = [];

  /** Puts something down so many metres along a pier, and `aside` from its middle line to the right. It was built facing the pier's right side. */
  const lay = (pier: number, along: number, aside: number, turn: number, parts: THREE.BufferGeometry[], up = 0) => {
    const { from, to } = island.piers[pier]!;
    const way = Math.atan2(to.x - from.x, to.z - from.z);
    const at = {
      x: from.x + Math.sin(way) * along - Math.cos(way) * aside,
      z: from.z + Math.cos(way) * along + Math.sin(way) * aside,
    };
    return put(parts, at, PAVED + up, way - Math.PI / 2 + turn);
  };
  const add = (...place: Parameters<typeof lay>) => void shapes.push(...lay(...place));
  const addNet = (pier: number, along: number, aside: number, turn: number, net: Net) => {
    add(pier, along, aside, turn, net.solid);
    threads.push(...lay(pier, along, aside, turn, [net.threads]));
  };
  /** A ring on the coping of one side of a pier, with a rope from it that ends in a coil. */
  const addMooring = (pier: number, along: number, side: -1 | 1, coiled: -1 | 1) => {
    const edge = island.piers[pier]!.halfWidth - 0.27;
    const turn = side > 0 ? 0 : Math.PI;
    add(pier, along, side * edge, turn, createMooringRing(), 0.035);
    const tail = [[0, 0.07, 0.03], [0.05 * coiled, 0.06, -0.14], [0.3 * coiled, 0.03, -0.32], [0.62 * coiled, 0.025, -0.3], [0.85 * coiled, 0.025, -0.42]] as const;
    add(pier, along, side * edge, turn, [createRope(tail.map((point) => new THREE.Vector3(...point)), 16)], 0.012);
    add(pier, along + coiled * side * 1.08, side * (edge - 0.62), turn, [createCoil(random)]);
  };
  const addCrate = (pier: number, along: number, aside: number, turn: number, wood: readonly [number, number], level = 0) =>
    add(pier, along, aside, turn, createCrate(random, wood), level * 0.305);

  // On the long pier, between its first two boats and at the third.
  addMooring(0, 31.6, -1, 1);
  addMooring(0, 47.6, -1, -1);
  addCrate(0, 38.4, -1.75, 0.1, BLUE_WOOD);
  addCrate(0, 39.15, -1.7, -0.08, BARE_WOOD);
  addCrate(0, 38.7, -1.72, 0.22, BARE_WOOD, 1);
  addNet(0, 40.9, -1.5, 0.4, createNetHeap(random, NETS.teal, 0.85, 0.4));
  addMooring(0, 60.4, -1, 1);
  addNet(0, 55, -1.45, 0, createDryingNet(NETS.rust));
  addCrate(0, 57.4, -1.6, 0.35, BLUE_WOOD);
  // Round the corner.
  addMooring(1, 28.6, -1, -1);
  addCrate(1, 22.4, -1.6, -0.15, BARE_WOOD);
  addCrate(1, 22.45, -1.62, 0.12, BLUE_WOOD, 1);
  // On the short pier.
  addMooring(2, 21.6, 1, -1);
  addMooring(2, 42.4, 1, 1);
  addNet(2, 32.2, 0.55, 0.9, createNetHeap(random, NETS.rust, 0.72, 0.34));
  addCrate(2, 30.6, 0.95, 0.06, BLUE_WOOD);
  addCrate(2, 30.62, 0.93, -0.2, BARE_WOOD, 1);

  const netting = new THREE.Mesh(mergeGeometries(threads.map((shape) => (shape.index ? shape.toNonIndexed() : shape))), createNetting());
  netting.receiveShadow = true;
  return { shapes, netting };
}
