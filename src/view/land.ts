import type * as THREE from 'three';
import type { CruiseState } from '../cruise/cruise';
import { island } from '../cruise/island';
import { createArch } from './arch';
import { createBoat } from './boats';
import type { Daylight } from './daylight';
import { createGround } from './ground';
import { createHarbour } from './harbour';
import { createLamplight } from './lamplight';
import { createLighthouse } from './lighthouse';
import { inlandOfSouthCoast, put } from './placing';
import { createPlanting } from './planting';
import type { Richness } from './richness';
import type { RigShadow } from './rigShadow';
import { createRuins } from './ruins';
import { PAINTED, createPainted } from './shapes';
import { createTerraces } from './terraces';
import { createVillage } from './village';
import { WASHED_BOULDER, WASHED_WALL } from './waterline';

/** Rowing boats pulled up on the sand of the pine cove, on land that already stops the rig. */
function createBeachedBoats() {
  const boats = [
    { x: -492, inland: 4.2, turn: 0.5, hull: 0x2f7fb0, trim: 0xf7f1e3 },
    { x: -486, inland: 5, turn: 0.15, hull: 0xf7f1e3, trim: 0xc9503c },
  ];
  return boats.flatMap(({ x, inland, turn, hull, trim }) => {
    const at = inlandOfSouthCoast(x, inland);
    const boat = createBoat({ length: 4.8, halfWidth: 0.95, hull, trim, kind: 'rowing' });
    return put(boat, at, island.elevationAt(at.x, at.z) + 0.25, turn);
  });
}

/** Adds the island, drawn from the same description that stops the rig. */
export function createLand(scene: THREE.Scene, rigShadow: RigShadow) {
  const village = createVillage();
  const harbour = createHarbour();
  const terraces = createTerraces();
  const place = (name: string) => island.landmarks.find((landmark) => landmark.name === name)!;
  const lighthouse = createLighthouse(place('Lighthouse'));
  const ruins = createRuins(place('Ruins'));
  const lamplight = createLamplight(
    [...village.litPanes, ...terraces.litPanes, ...lighthouse.litPanes],
    harbour.lamps,
    harbour.pavingHeight,
  );
  const buildings = [...village.buildings, ...lighthouse.buildings, ruins.site];
  const planting = createPlanting(buildings, terraces.olives);
  const ground = createGround(planting.pines);
  const arch = createArch();
  // Close to the shore the rig's shadow reaches the beach, the quay and the arch. Boats and dolphins share the painted material.
  for (const material of [ground.material, arch.material, PAINTED, WASHED_BOULDER, WASHED_WALL]) rigShadow.fallOn(material);
  scene.add(
    ground,
    arch,
    createPainted(village.walls),
    createPainted(harbour.stonework, WASHED_WALL),
    createPainted(harbour.fittings),
    createPainted(terraces.shapes),
    createPainted(createBeachedBoats()),
    createPainted(lighthouse.shapes),
    createPainted(ruins.shapes),
    ...planting.pieces.map(({ drawn }) => drawn),
    ...lamplight.parts,
    ...lighthouse.parts,
  );
  return {
    setRichness({ finePlants }: Richness) {
      for (const piece of planting.pieces) piece.drawFinelyWithin(finePlants);
    },
    update(state: CruiseState, daylight: Daylight) {
      lamplight.update(daylight);
      lighthouse.update(state, daylight);
    },
  };
}
