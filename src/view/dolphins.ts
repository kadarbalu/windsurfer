import * as THREE from 'three';
import { degrees } from '../angles';
import type { CruiseState } from '../cruise/cruise';
import { island, type Point } from '../cruise/island';
import { swellAt } from '../cruise/swell';
import { between, createRandom, type Random } from '../random';
import type { Daylight } from './daylight';
import { createDrops } from './drops';
import { createPainted, createRibbon, shade } from './shapes';

const POD = 4;
/** A little larger than life, so that they can be made out from the board. */
const SIZE = 1.35;
/** Metres per second. */
const SPEED = 8;
/** From one leap to the next. */
const LEAP_SECONDS = 2.5;
/** How far a dolphin rises above and sinks below the middle of its path, which lies this far under the water. */
const LEAP = 1.75;
const UNDER = 0.75;
/** Seconds a pod stays, and that pass until the next one comes. */
const VISIT_SECONDS = 20;
const FIRST_AFTER = 40;
const SHORTEST_PAUSE = 45;
const LONGEST_PAUSE = 100;
/** Seconds until they try again where there was no open water for them. */
const RETRY_SECONDS = 3;
/** Metres they keep away from the rig, and from the shore and boats, when they leap. */
const RIG_ROOM = 20;
const SHORE_ROOM = 40;
const DROPS = 420;
const MIST_EVERY = 4;

/** A dolphin with its nose pointing north, about 3 metres long. */
function createDolphin() {
  const [back, flank, belly] = [0x3d5568, 0x7f97a6, 0xe4e9ea].map((colour) => new THREE.Color(colour));
  const RINGS = 16;
  const SIDES = 12;
  const points: number[] = [];
  const colours: number[] = [];
  const cut = (i: number) => {
    const t = i / RINGS;
    // A beak, a full chest and a long, slim tail.
    const beak = 0.07 * Math.min(1, t / 0.03);
    const body = 0.31 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.09) / 0.95)) ** 0.62) ** 0.85;
    return { z: -1.5 + t * 2.75, radius: Math.max(beak * (1 - t), body, 0.03), bend: -0.32 * (t - 0.42) ** 2 };
  };
  const corner = (i: number, k: number) => {
    const { z, radius, bend } = cut(i);
    const around = (k / SIDES) * Math.PI * 2;
    const up = Math.cos(around);
    points.push(Math.sin(around) * radius * 0.88, up * radius + bend, z);
    const colour = up > 0.1 ? flank!.clone().lerp(back!, Math.min(1, (up - 0.1) * 2.2)) : flank!.clone().lerp(belly!, Math.min(1, (0.1 - up) * 2));
    colours.push(...colour.toArray());
  };
  for (let i = 0; i < RINGS; i++) {
    for (let k = 0; k < SIDES; k++) {
      corner(i, k), corner(i + 1, k + 1), corner(i, k + 1);
      corner(i, k), corner(i + 1, k), corner(i + 1, k + 1);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  body.computeVertexNormals();
  /** A fin between two edges, seen from both sides. */
  const fin = (front: number[][], rear: number[][]) => {
    const [a, b] = [front, rear].map((edge) => edge.map(([x, y, z]) => ({ x: x!, y: y!, z: z! })));
    return [createRibbon(a!, b!), createRibbon(b!, a!)].map((side) => shade(side, 0x34495a));
  };
  return [
    body,
    ...fin([[0, 0.22, -0.15], [0, 0.44, 0.08], [0, 0.6, 0.32]], [[0, 0.2, 0.35], [0, 0.36, 0.32], [0, 0.59, 0.36]]),
    ...[-1, 1].flatMap((side) => [
      ...fin(
        [[side * 0.2, -0.12, -0.62], [side * 0.42, -0.26, -0.42], [side * 0.55, -0.36, -0.16]],
        [[side * 0.2, -0.14, -0.36], [side * 0.36, -0.26, -0.26], [side * 0.54, -0.36, -0.12]],
      ),
      ...fin(
        [[0, -0.1, 1.05], [side * 0.26, -0.13, 1.2], [side * 0.46, -0.16, 1.45]],
        [[0, -0.12, 1.32], [side * 0.22, -0.14, 1.36], [side * 0.45, -0.16, 1.49]],
      ),
    ]),
  ];
}

/** A straight way through open water. */
interface Course {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}

const along = ({ x, z, heading }: Course, metres: number, aside = 0) => ({
  x: x + Math.sin(heading) * metres + Math.cos(heading) * aside,
  z: z - Math.cos(heading) * metres + Math.sin(heading) * aside,
});

/** A course that passes ahead of the rig and to one side, roughly its own way, if there is open water for it. */
function findCourse({ position, heading }: CruiseState, random: Random): Course | undefined {
  for (let attempt = 0; attempt < 12; attempt++) {
    const side = random() < 0.5 ? -1 : 1;
    const from = along({ ...position, heading }, 34 + random() * 16, side * (13 + random() * 11));
    const course = { ...from, heading: heading + side * degrees(random() * 14 - 5) };
    const isOpen = [0, 0.25, 0.5, 0.75, 1].every((share) => {
      const { x, z } = along(course, share * SPEED * VISIT_SECONDS);
      return island.nearestShore(x, z).distance > SHORE_ROOM + 15;
    });
    if (isOpen) return course;
  }
  return undefined;
}

/** Dolphins that leap past now and then in open water. They come and go under the surface, out of sight. */
export function createDolphins(scene: THREE.Scene, daylight: Daylight) {
  const random = createRandom(83);
  const splashes = createDrops(scene, daylight, DROPS, MIST_EVERY);
  const first = createPainted(createDolphin());
  first.castShadow = false;
  const pod = Array.from({ length: POD }, (_, i) => {
    const mesh = i ? first.clone() : first;
    mesh.visible = false;
    mesh.scale.setScalar(SIZE);
    mesh.rotation.order = 'YXZ';
    return {
      mesh,
      /** Its place in the pod, in metres, and how many seconds later than the first it leaps. */
      behind: i * 2.2 + random() * 1.5,
      aside: (i - (POD - 1) / 2) * 2.8 + random(),
      late: i * 0.4 + random() * 0.5,
      leap: -1,
      isOut: false,
    };
  });
  scene.add(...pod.map(({ mesh }) => mesh));

  let visit: { readonly course: Course; readonly began: number } | undefined;
  let nextVisit = FIRST_AFTER;

  /** Whether a dolphin that leaps at a place stays clear of the shore, and of the rig if that sails on as it does. */
  function hasRoom({ x, z }: Point, { position, heading, speed }: CruiseState) {
    const rig = along({ ...position, heading }, (speed * LEAP_SECONDS) / 2);
    const room = Math.min(Math.hypot(x - rig.x, z - rig.z), Math.hypot(x - position.x, z - position.z));
    return room > RIG_ROOM && island.nearestShore(x, z).distance > SHORE_ROOM;
  }

  function splash(at: THREE.Vector3, course: Course, water: number, drops: number) {
    for (let i = 0; i < drops; i++) {
      const [angle, outwards] = [between(0, Math.PI * 2), between(0.2, 1.7)];
      splashes.throwDrop({
        position: { x: at.x + Math.sin(angle) * 0.25, y: water + 0.05, z: at.z + Math.cos(angle) * 0.25 },
        velocity: {
          x: Math.sin(angle) * outwards + Math.sin(course.heading) * 1.5,
          y: between(1, 3.4),
          z: Math.cos(angle) * outwards - Math.cos(course.heading) * 1.5,
        },
        water,
      });
    }
  }

  return {
    update(state: CruiseState, seconds: number) {
      splashes.update(seconds);
      const { time } = state;
      if (!visit && time > nextVisit) {
        const course = findCourse(state, random);
        if (course) visit = { course, began: time };
        else nextVisit = time + RETRY_SECONDS;
      }
      if (!visit) return;

      const { course, began } = visit;
      for (const dolphin of pod) {
        const { mesh, behind, aside, late } = dolphin;
        const age = time - began - late;
        const leaps = age / LEAP_SECONDS;
        const { x, z } = along(course, age * SPEED - behind, aside);
        // At its deepest between two leaps, each dolphin leaps again or stays out of sight.
        if (Math.floor(leaps) !== dolphin.leap) {
          dolphin.leap = Math.floor(leaps);
          const top = along(course, (age + LEAP_SECONDS / 2) * SPEED - behind, aside);
          mesh.visible = age >= 0 && age < VISIT_SECONDS && hasRoom(top, state);
        }
        if (!mesh.visible) continue;

        const water = swellAt(x, z, time).height;
        const turn = leaps * Math.PI * 2;
        const height = -LEAP * Math.cos(turn) - UNDER;
        const climbing = (LEAP * Math.sin(turn) * Math.PI * 2) / LEAP_SECONDS;
        mesh.position.set(x, water + height, z);
        mesh.rotation.set(Math.atan(climbing / SPEED), -course.heading, 0);
        const isOut = height > -0.1;
        if (isOut !== dolphin.isOut) splash(mesh.position, course, water, isOut ? 14 : 30);
        dolphin.isOut = isOut;
      }
      const lastLate = Math.max(...pod.map(({ late }) => late));
      if (time - began > VISIT_SECONDS + LEAP_SECONDS + lastLate) {
        visit = undefined;
        nextVisit = time + SHORTEST_PAUSE + random() * (LONGEST_PAUSE - SHORTEST_PAUSE);
      }
    },
  };
}
