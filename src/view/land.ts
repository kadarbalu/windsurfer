import * as THREE from 'three';
import { island } from '../cruise/island';
import { createBoat } from './boats';
import { createGround } from './ground';
import { createHarbour } from './harbour';
import { createLamplight } from './lamplight';
import { inlandOfSouthCoast } from './placing';
import { createPlanting } from './planting';
import { createPainted } from './shapes';
import { createTerraces } from './terraces';
import { createVillage } from './village';

const ARCH_CLEARANCE = 17;
const LIMESTONE = 0xe3dccb;

/** Landmarks whose finished scenery is in place, so they no longer need a marker. */
const FINISHED = ['Sandy beach', 'Village', 'Olive terraces', 'West cove', 'Pine cove'];

/** The span joining the arch's pillar to the headland. */
function createArchSpan() {
  const { headland, pillar: rock } = island.arch;
  const length = headland.z - rock.z + 12;
  const span = new THREE.Mesh(
    new THREE.BoxGeometry(20, 10, length),
    new THREE.MeshStandardMaterial({ color: LIMESTONE, roughness: 1 }),
  );
  span.position.set(rock.x, ARCH_CLEARANCE + 5, (rock.z + headland.z) / 2);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(rock.radius * 0.65, rock.radius, rock.height, 10), span.material);
  pillar.position.set(rock.x, rock.height / 2 - 1, rock.z);
  return [span, pillar];
}

/** A plain post with a name, standing in for a landmark until it is built. */
function createMarker(name: string, x: number, z: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#17324d';
  pen.beginPath();
  pen.roundRect(0, 0, 512, 96, 48);
  pen.fill();
  pen.fillStyle = '#ffffff';
  pen.font = '600 52px system-ui, sans-serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(name, 256, 52);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const height = Math.max(island.elevationAt(x, z), 0);
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 0.8, 26, 8),
    new THREE.MeshStandardMaterial({ color: 0xff5a36 }),
  );
  post.position.set(x, height + 13, z);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, fog: false }));
  label.position.set(x, height + 31, z);
  label.scale.set(48, 9, 1);
  return [post, label];
}

/** Rowing boats pulled up on the sand of the pine coves, on land that already stops the rig. */
function createBeachedBoats() {
  const boats = [
    { x: -492, inland: 4.2, turn: 0.5, hull: 0x2f7fb0, trim: 0xf7f1e3 },
    { x: -486, inland: 5, turn: 0.15, hull: 0xf7f1e3, trim: 0xc9503c },
  ];
  return boats.flatMap(({ x, inland, turn, hull, trim }) => {
    const at = inlandOfSouthCoast(x, inland);
    const boat = createBoat({ length: 4.8, halfWidth: 0.95, hull, trim, kind: 'rowing' });
    return boat.map((part) => part.rotateY(turn).translate(at.x, island.elevationAt(at.x, at.z) + 0.25, at.z));
  });
}

/** Adds the island, drawn from the same description that stops the rig. */
export function createLand(scene: THREE.Scene) {
  const archway = createArchSpan();
  for (const part of archway) part.castShadow = part.receiveShadow = true;
  const village = createVillage();
  const harbour = createHarbour();
  const terraces = createTerraces();
  const lamplight = createLamplight([...village.litPanes, ...terraces.litPanes], harbour.lamps, island.quay.height);
  scene.add(
    createGround(),
    ...archway,
    createPainted(village.walls),
    createPainted(harbour.shapes),
    createPainted(terraces.shapes),
    createPainted(createBeachedBoats()),
    ...createPlanting(village.buildings, terraces.olives),
    ...lamplight.parts,
  );
  for (const { name, x, z } of island.landmarks) {
    if (!FINISHED.includes(name)) scene.add(...createMarker(name, x, z));
  }
  return { update: lamplight.update };
}
