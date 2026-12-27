import * as THREE from 'three';
import type { Random } from '../random';
import { shade } from './shapes';

/** Parts of a building. It stands on the origin and its front faces south (towards positive z). */
export interface Building {
  readonly walls: THREE.BufferGeometry[];
  /** Window panes of rooms where a lamp is lit after dark. */
  readonly litPanes: THREE.BufferGeometry[];
}

/** In metres, apart from the number of storeys. */
export interface HouseSize {
  readonly width: number;
  readonly depth: number;
  readonly storeys: number;
}

/** Metres from one floor to the next. */
export const STOREY = 3;
/** Walls reach this far below the ground at the door, because the ground falls away in front. */
const FOUNDATION = 4;
export const GLASS = 0x34505f;
const TILES = [0xa94f33, 0xda8a5c] as const;

const box = (width: number, height: number, depth: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(width, height, depth).translate(x, y + height / 2, z);

/** A flat shape with a round top, for doors and bell openings, facing south. */
function createArchway(width: number, height: number) {
  const outline = new THREE.Shape();
  outline.moveTo(-width / 2, 0).lineTo(width / 2, 0).lineTo(width / 2, height - width / 2);
  outline.absarc(0, height - width / 2, width / 2, 0, Math.PI, false);
  return new THREE.ShapeGeometry(outline, 5);
}

/** A tiled roof with its ridge running east to west. */
function createTiledRoof(width: number, depth: number, rise: number, y: number) {
  const gable = new THREE.Shape();
  gable.moveTo(-depth / 2, 0).lineTo(depth / 2, 0).lineTo(depth / 2, 0.2).lineTo(0, rise).lineTo(-depth / 2, 0.2);
  const roof = new THREE.ExtrudeGeometry(gable, { depth: width, bevelEnabled: false });
  return shade(roof.translate(0, 0, -width / 2).rotateY(Math.PI / 2).translate(0, y, 0), ...TILES);
}

/** A window with shutters, facing south. */
function createWindow(shutters: number, x: number, y: number, z: number, turn = 0) {
  const place = (shape: THREE.BufferGeometry) => shape.rotateY(turn);
  return {
    pane: place(new THREE.PlaneGeometry(0.85, 1.2).translate(x, y, z + 0.04)),
    frame: [-1, 1].map((side) =>
      shade(place(new THREE.BoxGeometry(0.42, 1.3, 0.1).translate(x + side * 0.66, y, z + 0.05)), shutters),
    ),
  };
}

/** A village house: plain walls, coloured shutters, and a tiled roof or a flat one to sit on. */
export function createHouse(random: Random, { width, depth, storeys }: HouseSize, wall: number, shutters: number): Building {
  const height = storeys * STOREY + 0.4;
  const shaded = new THREE.Color(wall).multiplyScalar(0.94).getHex();
  const walls = [shade(box(width, height + FOUNDATION, depth, 0, -FOUNDATION, 0), shaded, wall)];
  const litPanes: THREE.BufferGeometry[] = [];

  if (random() < 0.4) walls.push(createTiledRoof(width + 0.7, depth + 0.9, 1.7, height));
  else {
    // A low wall around the roof, and often a small room on top.
    const [t, rim] = [0.3, 0.7];
    for (const side of [-1, 1]) {
      walls.push(shade(box(width, rim, t, 0, height, side * (depth / 2 - t / 2)), wall));
      walls.push(shade(box(t, rim, depth - t * 2, side * (width / 2 - t / 2), height, 0), wall));
    }
    if (random() < 0.6) {
      const side = random() < 0.5 ? -1 : 1;
      walls.push(shade(box(width * 0.45, 2.5, depth * 0.5, side * width * 0.22, height, -depth * 0.2), shaded, wall));
    }
  }
  walls.push(shade(box(0.7, 1.5, 0.7, width * 0.28, height + 0.6, -depth * 0.12), wall));

  /** Doors and windows side by side on each storey. */
  const across = Math.floor(width / 2.4);
  const doorAt = Math.floor(random() * across);
  const addWindow = (x: number, y: number, z: number, turn: number) => {
    const { pane, frame } = createWindow(shutters, x, y, z, turn);
    if (random() < 0.42) litPanes.push(pane);
    else walls.push(shade(pane, GLASS));
    walls.push(...frame);
  };
  for (let storey = 0; storey < storeys; storey++) {
    const y = storey * STOREY + 1.75;
    for (let i = 0; i < across; i++) {
      const x = ((i + 0.5) / across - 0.5) * width;
      if (storey === 0 && i === doorAt) {
        walls.push(shade(createArchway(1.15, 2.3).translate(x, 0.05, depth / 2 + 0.04), shutters));
        walls.push(shade(box(1.7, 0.25, 0.9, x, -0.2, depth / 2 + 0.4), 0xd8cdb8));
      } else addWindow(x, y, depth / 2, 0);
    }
    addWindow(depth * 0.12, y, width / 2, Math.PI / 2);
    addWindow(-depth * 0.12, y, width / 2, -Math.PI / 2);
  }
  // A balcony over the door on some of the taller houses.
  if (storeys > 1 && random() < 0.5) {
    const x = ((doorAt + 0.5) / across - 0.5) * width;
    walls.push(shade(box(2.4, 0.18, 1.1, x, STOREY + 0.2, depth / 2 + 0.5), 0xe6dcc8));
    walls.push(shade(box(2.4, 0.75, 0.08, x, STOREY + 0.38, depth / 2 + 1), shutters));
  }
  return { walls, litPanes };
}

/** A sloping cloth awning over a café's front, with posts. Its back edge is at z 0. */
export function createAwning(width: number, cloth: number) {
  const stripes = Math.round(width / 0.7);
  const roof = Array.from({ length: stripes }, (_, i) => {
    const x = ((i + 0.5) / stripes - 0.5) * width;
    const stripe = new THREE.BoxGeometry(width / stripes, 0.08, 2.7).rotateX(0.24).translate(x, 2.55, 1.25);
    return shade(stripe, i % 2 ? 0xfbf3e2 : cloth);
  });
  const posts = [-1, 1].map((side) => shade(box(0.1, 2.9, 0.1, side * (width / 2 - 0.15), -0.6, 2.4), 0xf3ead8));
  return [...roof, ...posts];
}

/** The church above the village: a white nave with a blue dome, and a bell tower beside it. */
export function createChurch(): Building {
  const [white, shaded, blue, deepBlue, dark] = [0xfffaf0, 0xe2d8c8, 0x3f86c4, 0x1f5f9e, 0x3b4654];
  const dome = (radius: number, x: number, y: number, z: number) =>
    shade(new THREE.SphereGeometry(radius, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y, z), deepBlue, blue);
  const cross = (x: number, y: number, z: number) => [
    shade(box(0.14, 1.5, 0.14, x, y, z), white),
    shade(box(0.8, 0.14, 0.14, x, y + 0.95, z), white),
  ];
  const tower = { x: 7.4, z: 3.2, width: 4, height: 15 };
  const walls = [
    // The terrace it stands on.
    shade(box(24, 7, 17, 1.5, -6.9, 0.8), 0xcdbfa6, 0xe9dfca),
    shade(box(10, 7, 13, 0, -1, 0), shaded, white),
    shade(box(10.6, 0.5, 13.6, 0, 6, 0), white),
    shade(new THREE.CylinderGeometry(3.9, 3.9, 2, 16).translate(0, 7.4, -1), shaded, white),
    dome(3.9, 0, 8.4, -1),
    ...cross(0, 12.2, -1),
    shade(createArchway(2, 3.6).translate(0, 0.1, 6.54), deepBlue),
    shade(new THREE.CircleGeometry(0.75, 12).translate(0, 5, 6.54), dark),
    shade(box(tower.width, tower.height + 1, tower.width, tower.x, -1, tower.z), shaded, white),
    shade(box(tower.width + 0.6, 0.4, tower.width + 0.6, tower.x, 9.6, tower.z), white),
    shade(box(tower.width + 0.6, 0.4, tower.width + 0.6, tower.x, tower.height, tower.z), white),
    dome(1.8, tower.x, tower.height + 0.4, tower.z),
    ...cross(tower.x, tower.height + 2.1, tower.z),
    ...[0, 1, 2, 3].map((side) =>
      shade(
        createArchway(1.7, 3.6)
          .translate(0, 10.6, tower.width / 2 + 0.04)
          .rotateY((side * Math.PI) / 2)
          .translate(tower.x, 0, tower.z),
        dark,
      ),
    ),
  ];
  const litPanes = [-1, 1].flatMap((side) =>
    [-3.5, 0, 3.5].map((along) =>
      createArchway(0.9, 2.4).translate(along, 2, 5.04).rotateY((side * Math.PI) / 2),
    ),
  );
  return { walls, litPanes };
}
