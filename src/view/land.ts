import * as THREE from 'three';
import { island } from '../cruise/island';
import { createGround } from './ground';
import { createPlanting } from './planting';

const ARCH_CLEARANCE = 17;
const LIMESTONE = 0xe3dccb;

/** Landmarks whose finished scenery is in place, so they no longer need a marker. */
const FINISHED = ['Sandy beach'];

/** The piers have straight edges the ground's grid can't draw, so each gets its own deck over it. */
function createPiers() {
  const stone = new THREE.MeshStandardMaterial({ color: 0xcfc4ae, roughness: 1 });
  return island.piers.map(({ from, to, halfWidth, height }) => {
    const length = Math.hypot(to.x - from.x, to.z - from.z) + halfWidth * 2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2, height + 1, length), stone);
    deck.position.set((from.x + to.x) / 2, (height - 1) / 2 + 0.02, (from.z + to.z) / 2);
    deck.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    return deck;
  });
}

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

/** Adds the island, drawn from the same description that stops the rig. */
export function createLand(scene: THREE.Scene) {
  const stonework = [...createPiers(), ...createArchSpan()];
  for (const part of stonework) part.castShadow = part.receiveShadow = true;
  scene.add(createGround(), ...createPlanting(), ...stonework);
  for (const { name, x, z } of island.landmarks) {
    if (!FINISHED.includes(name)) scene.add(...createMarker(name, x, z));
  }
}
