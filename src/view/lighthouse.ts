import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CruiseState } from '../cruise/cruise';
import { island, type Point } from '../cruise/island';
import { createRandom } from '../random';
import type { Daylight } from './daylight';
import { createHouse } from './houses';
import { createHalos, WARM } from './lamplight';
import { facing, put } from './placing';
import { shade } from './shapes';

const WHITE = [0xe9e2d2, 0xffffff] as const;
const RED = 0xc8452f;
const DARK = 0x2f3a42;
/** In metres above its foot. */
const TOWER_HEIGHT = 19;
const LAMP_HEIGHT = TOWER_HEIGHT + 1.9;
const SECONDS_PER_TURN = 14;
/** Metres until the light has faded away. */
const BEAM_LENGTH = 130;

const round = (top: number, bottom: number, height: number, y: number, sides = 14) =>
  new THREE.CylinderGeometry(top, bottom, height, sides).translate(0, y + height / 2, 0);

/** Thin upright posts in a circle, standing at height `y`. */
const ringOfPosts = (count: number, radius: number, width: number, height: number, y: number) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const post = new THREE.BoxGeometry(width, height, width);
    return shade(post.translate(Math.cos(angle) * radius, y + height / 2, Math.sin(angle) * radius), DARK);
  });

/** Two opposite beams that fade out along their length. */
function createBeams() {
  // Narrower cones inside wider ones, so that the light is brightest in the middle.
  const beam = mergeGeometries(
    [5, 3.6, 2.4, 1.2].map((radius) =>
      new THREE.CylinderGeometry(radius, radius / 10, BEAM_LENGTH, 14, 8, true).translate(0, BEAM_LENGTH / 2, 0),
    ),
  );
  const points = beam.getAttribute('position');
  const colours = Array.from({ length: points.count }, (_, i) => {
    const left = (1 - points.getY(i) / BEAM_LENGTH) ** 2;
    return new THREE.Color(WARM).multiplyScalar(left).toArray();
  });
  beam.setAttribute('color', new THREE.Float32BufferAttribute(colours.flat(), 3));
  const light = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false,
  });
  const beams = new THREE.Group();
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(beam, light);
    mesh.rotation.z = (side * Math.PI) / 2;
    beams.add(mesh);
  }
  return { beams, light };
}

/** The lighthouse on the island's north-western point, with its keeper's cottage. Its beams turn after dark. */
export function createLighthouse(at: Point) {
  const ground = island.elevationAt(at.x, at.z);
  const cottageAt = { x: at.x + 13, z: at.z + 9 };
  const cottage = createHouse(createRandom(61), { width: 8.5, depth: 6, storeys: 1 }, 0xffffff, 0x2f77b5);
  const cottageTurn = facing(cottageAt, island.nearestCoast(cottageAt.x, cottageAt.z).point);
  const cottageFloor = island.elevationAt(cottageAt.x, cottageAt.z) + 0.5;

  const bandAt = (y: number) => 3.1 - (3.1 - 2.05) * (y / TOWER_HEIGHT);
  const tower = [
    shade(round(4.6, 4.9, 6, -5.2), 0xcdbfa6, 0xe9dfca),
    shade(round(2.05, 3.1, TOWER_HEIGHT, 0), ...WHITE),
    ...[5.2, 12.2].map((y) => shade(round(bandAt(y + 3) + 0.03, bandAt(y) + 0.03, 3, y), RED)),
    ...[3.6, 9.6, 16.4].map((y) => shade(new THREE.BoxGeometry(0.7, 1.2, 0.3).translate(0, y, bandAt(y) - 0.02), DARK)),
    shade(new THREE.BoxGeometry(1.2, 2.2, 0.4).translate(0, 1.1, 2.95), RED),
    // The gallery and its rail, the lantern room and its roof.
    shade(round(2.9, 2.5, 0.5, TOWER_HEIGHT), DARK),
    ...ringOfPosts(12, 2.75, 0.08, 1, TOWER_HEIGHT + 0.5),
    shade(new THREE.TorusGeometry(2.75, 0.06, 4, 24).rotateX(Math.PI / 2).translate(0, TOWER_HEIGHT + 1.5, 0), DARK),
    ...ringOfPosts(6, 1.5, 0.12, 3.1, TOWER_HEIGHT + 0.5),
    shade(new THREE.ConeGeometry(2, 1.5, 14).translate(0, TOWER_HEIGHT + 3.6, 0), RED),
    shade(new THREE.SphereGeometry(0.28, 8, 6).translate(0, TOWER_HEIGHT + 4.5, 0), DARK),
  ];
  const turn = facing(at, island.nearestCoast(at.x, at.z).point);
  const lampAt = new THREE.Vector3(at.x, ground + LAMP_HEIGHT, at.z);
  const lens = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xf6ecd2, emissive: WARM, roughness: 0.3 }),
  );
  lens.position.copy(lampAt);
  const halo = createHalos([lampAt], 16);
  const { beams, light } = createBeams();
  beams.position.copy(lampAt);

  return {
    shapes: [...put(tower, at, ground + 0.8, turn), ...put(cottage.walls, cottageAt, cottageFloor, cottageTurn)],
    litPanes: put(cottage.litPanes, cottageAt, cottageFloor, cottageTurn),
    buildings: [{ ...at, room: 9 }, { ...cottageAt, room: 8 }],
    parts: [lens, halo, beams],
    update({ time }: Pick<CruiseState, 'time'>, { lampsOn }: Daylight) {
      lens.material.emissiveIntensity = lampsOn * 1.6;
      halo.material.opacity = lampsOn * 0.9;
      light.opacity = lampsOn * 0.11;
      beams.rotation.y = (time / SECONDS_PER_TURN) * Math.PI * 2;
      halo.visible = beams.visible = lampsOn > 0;
    },
  };
}
