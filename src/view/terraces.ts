import type * as THREE from 'three';
import { smooth } from '../angles';
import { island, type Point } from '../cruise/island';
import { createRandom } from '../random';
import { createHouse } from './houses';
import { facing, firstNorthOf, put } from './placing';
import type { Spot } from './scattering';
import { createRibbon, shade } from './shapes';

/** How far the terraces reach along the hill that the island definition raises for them, in metres. */
const WEST = 555;
const EAST = 748;
/** The ground height at the foot of the lowest wall, and from each wall's foot to the next. */
const LOWEST = 8;
const RISE = 3;
const WALLS = 11;
const WALL_HEIGHT = 1.8;
/** Metres between the points that a wall is drawn through. */
const COLUMN = 3;
/** All of this hill's coast lies north of this. */
const SOUTH = 235;
/** No terraces north of this. */
const CREST = 20;

/** How much a spot at some height belongs to the terraces, from 0 to 1. The ground is tilled there. */
export function terracesAt(x: number, z: number, height: number) {
  if (x < WEST - 20 || x > EAST + 20 || z < CREST) return 0;
  const top = LOWEST + WALLS * RISE;
  return (
    smooth((x - WEST + 15) / 20) * smooth((EAST + 15 - x) / 20) *
    smooth((height - LOWEST + 2) / 2) * smooth((top + 2 - height) / 4)
  );
}

/** Where the hillside reaches a height, straight north of the south coast. */
const reaching = (height: number, x: number) =>
  firstNorthOf({ x, z: SOUTH }, CREST, (px, pz) => island.elevationAt(px, pz) >= height);

/** The olive terraces: dry stone walls with level ground behind them, a farmhouse, and where the olive trees stand. */
export function createTerraces() {
  const random = createRandom(31);
  const shapes: THREE.BufferGeometry[] = [];
  const olives: Spot[] = [];
  const farm = { wall: 4, x: 662 };
  const litPanes: THREE.BufferGeometry[] = [];

  for (let wall = 0; wall < WALLS; wall++) {
    const foot = LOWEST + wall * RISE;
    const top = foot + WALL_HEIGHT;
    // The walls end raggedly, some further along the hill than others.
    const from = WEST + random() * 18;
    const to = EAST - random() * 18;
    const columns: { front: Point; back: Point }[] = [];
    for (let x = from; x < to; x += COLUMN) {
      const front = reaching(foot, x);
      const back = reaching(top, x);
      if (front && back) columns.push({ front, back });
    }
    if (columns.length < 4) continue;
    const line = (side: 'front' | 'back', y: number, south = 0) =>
      columns.map((column) => ({ x: column[side].x, y, z: column[side].z + south }));
    shapes.push(
      shade(createRibbon(line('front', top + 0.12), line('front', foot - 1.2, 0.35)), 0xb3a483, 0xf3e8cf),
      shade(createRibbon(line('front', top + 0.12, -0.7), line('front', top + 0.12)), 0xf6edd8),
      shade(createRibbon(line('back', top, -0.5), line('front', top)), 0xa9ab58),
    );

    let next = 0;
    columns.forEach(({ front, back }) => {
      if (front.x < next) return;
      const middle = { x: front.x, z: front.z + (back.z - front.z) * (0.45 + random() * 0.2) };
      next = front.x + 5.5 + random() * 3;
      if (wall === farm.wall && Math.abs(front.x - farm.x) < 11) return;
      if (wall === farm.wall - 1 && Math.abs(front.x - farm.x) < 5) return;
      if (random() < 0.93) olives.push({ ...middle, y: top, size: 0.75 + random() * 0.4 });
    });
    if (wall === farm.wall) {
      const front = reaching(foot, farm.x)!;
      const at = { x: farm.x, z: front.z - 5 };
      const turn = facing(at, island.nearestCoast(at.x, at.z).point);
      const house = createHouse(random, { width: 11, depth: 7, storeys: 2 }, 0xe8d3a8, 0x4d8c74);
      shapes.push(...put(house.walls, at, top, turn));
      litPanes.push(...put(house.litPanes, at, top, turn));
    }
  }
  return { shapes, litPanes, olives };
}
