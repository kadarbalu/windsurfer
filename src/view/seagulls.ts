import * as THREE from 'three';
import { smooth } from '../angles';
import type { CruiseState } from '../cruise/cruise';
import { island } from '../cruise/island';
import { createRandom, type Random } from '../random';
import { MAST_TOP } from './boats';
import { createLump, join, shade } from './shapes';

/** Where gulls circle, how many, and at least how many metres they stay above the ground and the masts there. */
const HAUNTS = [
  { x: 285, z: 278, gulls: 7, above: 8 },
  { x: -95, z: 248, gulls: 5, above: 6 },
  { x: -497, z: 178, gulls: 4, above: 8 },
  { x: -850, z: 8, gulls: 4, above: 8 },
  { x: -775, z: -262, gulls: 5, above: 8 },
  { x: -455, z: -258, gulls: 4, above: 8 },
  { x: 190, z: -262, gulls: 6, above: 6 },
  { x: 653, z: -336, gulls: 4, above: 9 },
  { x: 990, z: 0, gulls: 5, above: 7 },
  { x: 640, z: 250, gulls: 4, above: 8 },
];
type Haunt = (typeof HAUNTS)[number];
/** Metres per second. */
const SPEED = 8.5;
/** A little larger than life, so that they can be made out from the water. */
const SIZE = 1.6;
const GRAVITY = 9.8;
/** Gulls in one haunt rise and sink together, each at least this many metres above the one below. */
const LAYER = 1.7;
/** Seconds between the places from which a gull's direction and turning are read. */
const MOMENT = 0.1;
/** Metres from the body to the bend in each wing, and to its tip. */
const BEND = 0.42;
const TIP = 1.0;

/** A gull with its wings spread level, its beak pointing north. */
function createGull() {
  const random = createRandom(3);
  const body = shade(createLump(random, 0.02).scale(0.13, 0.12, 0.38), 0xf2f0ea, 0xffffff);
  const head = shade(createLump(random, 0.02).scale(0.09, 0.09, 0.12).translate(0, 0.05, -0.38), 0xffffff);
  const beak = shade(new THREE.ConeGeometry(0.03, 0.15, 5).rotateX(-Math.PI / 2).translate(0, 0.03, -0.55), 0xeeaa2e);
  const tail = shade(new THREE.ConeGeometry(0.15, 0.3, 4).scale(1, 1, 0.15).rotateX(-Math.PI / 2).translate(0, 0, 0.47), 0xffffff);
  /** A flat piece of wing between two cuts across it, each given as distance out, front edge and back edge. */
  const piece = (side: number, [x1, front1, back1]: number[], [x2, front2, back2]: number[], colour: number) => {
    const flat = new THREE.BufferGeometry();
    const corners = [[x1, front1], [x1, back1], [x2, back2], [x1, front1], [x2, back2], [x2, front2]];
    if (side < 0) corners.reverse();
    flat.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([x, z]) => [side * x!, 0.04, z!]), 3));
    return shade(flat, colour);
  };
  const wings = [-1, 1].flatMap((side) => [
    piece(side, [0.05, -0.2, 0.16], [BEND, -0.27, 0.1], 0xdde3e8),
    piece(side, [BEND, -0.27, 0.1], [0.8, -0.1, 0.11], 0xe6ebef),
    piece(side, [0.8, -0.1, 0.11], [TIP, 0.1, 0.15], 0x2d3238),
  ]);
  for (const wing of wings) wing.computeVertexNormals();
  return join(body, head, beak, tail, ...wings);
}

/** One gull's wandering circles, as a place for every moment. They never end, so it never appears or vanishes. */
function createFlight({ x, z, above }: Haunt, random: Random) {
  const radius = 13 + random() * 13;
  const way = random() < 0.5 ? -1 : 1;
  const turning = (way * SPEED) / radius;
  const [start, driftA, driftB] = [random() * 6.3, random() * 6.3, random() * 6.3];
  const wander = 12 + random() * 12;
  const across = (time: number) => ({
    x: x + wander * Math.sin(time * 0.071 + driftA) + radius * Math.cos(turning * time + start),
    z: z + wander * Math.sin(time * 0.053 + driftB) + radius * Math.sin(turning * time + start),
  });
  // High enough for the highest ground and masts that its circles can cross.
  let ground = 0;
  const reach = wander * Math.SQRT2 + radius;
  for (let dx = -reach; dx <= reach; dx += 6) {
    for (let dz = -reach; dz <= reach; dz += 6) {
      if (Math.hypot(dx, dz) < reach) ground = Math.max(ground, island.elevationAt(x + dx, z + dz));
    }
  }
  if (island.sailboats.some((boat) => Math.hypot(boat.x - x, boat.z - z) < reach + 8)) ground = Math.max(ground, MAST_TOP);
  return {
    /** The lowest that it may fly on average, as it rises and sinks by 3 metres. */
    lowest: ground + above + 3,
    at: (time: number, height: number, target: THREE.Vector3) => {
      const place = across(time);
      return target.set(place.x, height + 3 * Math.sin(time * 0.21 + x), place.z);
    },
    /** From 0 while it glides to 1 while it beats its wings. */
    effort: (time: number) => smooth((Math.sin(time * 0.37 + driftB) + Math.sin(time * 0.23 + driftA) - 0.35) * 1.6),
    beat: start,
  };
}

/** The gulls of one haunt, each at its own height, so that they never meet. */
function createFlock(haunt: Haunt, random: Random) {
  const flights = Array.from({ length: haunt.gulls }, () => createFlight(haunt, random));
  let height = 0;
  return flights
    .sort((a, b) => a.lowest - b.lowest)
    .map((flight) => ({ ...flight, height: (height = Math.max(flight.lowest, height + LAYER)) }));
}

/** Seagulls circling over the coast, gliding and now and then beating their wings. */
export function createSeagulls(scene: THREE.Scene) {
  const random = createRandom(71);
  const flights = HAUNTS.flatMap((haunt) => createFlock(haunt, random));
  const shape = createGull();
  /** How steeply the inner and the outer part of each gull's wings rise. */
  const slopes = new THREE.InstancedBufferAttribute(new Float32Array(flights.length * 2), 2).setUsage(THREE.DynamicDrawUsage);
  shape.setAttribute('slopes', slopes);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 slopes;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        float aside = abs(position.x);
        transformed.y += min(aside, ${BEND.toFixed(2)}) * slopes.x + max(aside - ${BEND.toFixed(2)}, 0.0) * slopes.y;`,
      );
  };
  const gulls = new THREE.InstancedMesh(shape, material, flights.length);
  gulls.frustumCulled = false;
  scene.add(gulls);

  const [before, now, after] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const place = new THREE.Object3D();
  place.rotation.order = 'YXZ';
  place.scale.setScalar(SIZE);
  return {
    update({ time }: CruiseState) {
      flights.forEach((flight, i) => {
        flight.at(time - MOMENT, flight.height, before);
        flight.at(time, flight.height, now);
        flight.at(time + MOMENT, flight.height, after);
        const [inX, inZ] = [(now.x - before.x) / MOMENT, (now.z - before.z) / MOMENT];
        const [outX, outZ] = [(after.x - now.x) / MOMENT, (after.z - now.z) / MOMENT];
        const speed = Math.hypot(outX, outZ);
        // It leans into its turns, as far as the turn needs at this speed.
        const turnRate = (inX * outZ - inZ * outX) / (speed ** 2 * MOMENT);
        place.position.copy(now);
        place.rotation.set(
          Math.atan2(after.y - before.y, speed * 2 * MOMENT),
          -Math.atan2(outX, -outZ),
          -Math.atan((turnRate * speed) / GRAVITY),
        );
        place.updateMatrix();
        gulls.setMatrixAt(i, place.matrix);
        const effort = flight.effort(time);
        const beat = time * 13 + flight.beat;
        // Beating, the outer wing follows the inner one a little late. Gliding, the wings are held in a shallow M.
        slopes.setXY(
          i,
          0.22 * (1 - effort) + effort * (0.1 + 0.6 * Math.sin(beat)),
          -0.16 * (1 - effort) + effort * 0.75 * Math.sin(beat - 0.9),
        );
      });
      gulls.instanceMatrix.needsUpdate = slopes.needsUpdate = true;
    },
  };
}
