import type * as THREE from 'three';
import { smooth } from '../angles';
import { island, type Point } from '../cruise/island';
import { createRandom } from '../random';
import { createAwning, createChurch, createHouse, STOREY, type Building } from './houses';
import { facing, inlandOfSouthCoast, put, type Site } from './placing';
import { createBougainvillea } from './plants';

/** The village climbs the slope above the harbour in rows, each shorter than the one below. */
const MIDDLE = 262;
const ROWS = [
  { inland: 17, halfWidth: 82 },
  { inland: 30, halfWidth: 78 },
  { inland: 43, halfWidth: 68 },
  { inland: 56, halfWidth: 54 },
  { inland: 69, halfWidth: 40 },
  { inland: 82, halfWidth: 22 },
];
/** Plants keep this many metres from the middle of a building. */
const BUILDING_ROOM = 7.5;
const CHURCH = { x: 268, inland: 58, room: 15 };

const WALLS = [0xffffff, 0xffffff, 0xffffff, 0xfffcf4, 0xfffcf4, 0xfff3dc];
const SHUTTERS = [0x2f77b5, 0x3f8fae, 0x4d8c74, 0x2f77b5, 0xb5583f];
const AWNINGS = [0xc9503c, 0x2f7fb0, 0xd99a35];

/** How much a spot this far inland belongs to the village, from 0 to 1. The ground is paved there. */
export function villageAt(x: number, z: number, inland: number) {
  if (z < 0) return 0;
  const halfWidth = 96 - Math.max(0, inland - 25) * 0.9;
  return smooth((halfWidth - Math.abs(x - MIDDLE)) / 14) * smooth((96 - inland) / 14);
}

/** The white village: its walls and roofs, the windows that light up, and where its buildings stand. */
export function createVillage() {
  const random = createRandom(23);
  const walls: THREE.BufferGeometry[] = [];
  const litPanes: THREE.BufferGeometry[] = [];
  const buildings: Site[] = [];
  const add = (building: Building, at: Point, height: number, turn: number) => {
    walls.push(...put(building.walls, at, height, turn));
    litPanes.push(...put(building.litPanes, at, height, turn));
    buildings.push({ ...at, room: BUILDING_ROOM });
  };
  const seaward = (at: Point) => facing(at, island.nearestCoast(at.x, at.z).point);
  const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]!;

  const church = inlandOfSouthCoast(CHURCH.x, CHURCH.inland);
  add(createChurch(), church, island.elevationAt(church.x, church.z) + 1.6, seaward(church));

  ROWS.forEach(({ inland, halfWidth }, row) => {
    let x = MIDDLE - halfWidth + random() * 4;
    while (x < MIDDLE + halfWidth) {
      const width = 6 + random() * 3.2;
      x += width / 2;
      const at = inlandOfSouthCoast(x, inland + random() * 3);
      // Lanes run up between some of the houses.
      x += width / 2 + (random() < 0.3 ? 3 : 0.5);
      if (Math.hypot(at.x - church.x - 1, at.z - church.z) < CHURCH.room) continue;
      const size = { width, depth: 6 + random() * 1.6, storeys: random() < (row === 0 ? 0.7 : 0.4) ? 2 : 1 };
      const turn = seaward(at) + (random() - 0.5) * 0.16;
      const front = { x: at.x + Math.sin(turn) * (size.depth / 2), z: at.z + Math.cos(turn) * (size.depth / 2) };
      const back = { x: 2 * at.x - front.x, z: 2 * at.z - front.z };
      // Level with the ground at the door, unless the slope behind would then reach the roof.
      const floor = Math.max(
        island.elevationAt(front.x, front.z) + 0.15,
        island.elevationAt(back.x, back.z) - size.storeys * STOREY + 0.6,
      );
      add(createHouse(random, size, pick(WALLS), pick(SHUTTERS)), at, floor, turn);
      if (row === 0 && random() < 0.45) {
        walls.push(...put(createAwning(width * 0.85, pick(AWNINGS)), front, floor - 0.1, turn));
      } else if (random() < 0.35) {
        const beside = (random() < 0.5 ? -1 : 1) * width * 0.42;
        const wall = {
          x: front.x + Math.cos(turn) * beside + Math.sin(turn) * 0.3,
          z: front.z - Math.sin(turn) * beside + Math.cos(turn) * 0.3,
        };
        walls.push(...put([createBougainvillea(random)], wall, floor - 0.1, turn));
      }
    }
  });
  return { walls, litPanes, buildings };
}
