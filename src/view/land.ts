import * as THREE from 'three';
import { island } from '../cruise/island';

const CELL = 4;
const ARCH_CLEARANCE = 17;

const SAND = new THREE.Color(0xecd9a6);
const LIMESTONE = new THREE.Color(0xe3dccb);
const SCRUB = new THREE.Color(0x7f9f55);
const PINE = new THREE.Color(0x557f4a);

/** The ground, as a grid whose edge is pulled onto the shoreline so the coast is smooth. */
function createGround() {
  const { west, east, north, south } = island.bounds;
  const columns = Math.ceil((east - west) / CELL);
  const rows = Math.ceil((south - north) / CELL);
  const corner = (column: number, row: number) => {
    const x = west + column * CELL;
    const z = north + row * CELL;
    const { distance, point } = island.nearestShore(x, z);
    if (Math.abs(distance) < CELL * 0.6) return { at: new THREE.Vector3(point.x, 0, point.z), land: false };
    return { at: new THREE.Vector3(x, Math.max(island.elevationAt(x, z), -1), z), land: distance < 0 };
  };
  const grid = Array.from({ length: (columns + 1) * (rows + 1) }, (_, i) =>
    corner(i % (columns + 1), Math.floor(i / (columns + 1))),
  );

  const positions: number[] = [];
  const colours: number[] = [];
  const normal = new THREE.Vector3();
  const face = new THREE.Triangle();
  const addFace = (...corners: number[]) => {
    const [a, b, c] = corners.map((i) => grid[i]!);
    if (!a!.land && !b!.land && !c!.land) return;
    face.set(a!.at, b!.at, c!.at).getNormal(normal);
    const height = (a!.at.y + b!.at.y + c!.at.y) / 3;
    const colour = normal.y < 0.75 ? LIMESTONE : height < 2.5 ? SAND : height < 45 ? SCRUB : PINE;
    for (const { at } of [a!, b!, c!]) {
      positions.push(at.x, at.y, at.z);
      colours.push(colour.r, colour.g, colour.b);
    }
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * (columns + 1) + column;
      addFace(i, i + columns + 1, i + 1);
      addFace(i + 1, i + columns + 1, i + columns + 2);
    }
  }
  const ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ground.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  ground.computeVertexNormals();
  return new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
}

/** The piers have straight edges the ground's grid can't draw, so each gets its own deck over it. */
function createPiers() {
  const stone = new THREE.MeshStandardMaterial({ color: 0xcfc4ae, roughness: 1 });
  return island.piers.map(({ from, to, halfWidth }) => {
    const length = Math.hypot(to.x - from.x, to.z - from.z) + halfWidth * 2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2, 3, length), stone);
    deck.position.set((from.x + to.x) / 2, 0.1, (from.z + to.z) / 2);
    deck.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    return deck;
  });
}

/** The span joining the arch's pillar to the headland. */
function createArchSpan() {
  const { archPillar } = island;
  const headland = island.landmarks.find(({ name }) => name === 'Sea arch')!;
  const length = headland.z - archPillar.z + 12;
  const span = new THREE.Mesh(
    new THREE.BoxGeometry(20, 10, length),
    new THREE.MeshStandardMaterial({ color: LIMESTONE, roughness: 1 }),
  );
  span.position.set(archPillar.x, ARCH_CLEARANCE + 5, (archPillar.z + headland.z) / 2);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(9, 14, 24, 10), span.material);
  pillar.position.set(archPillar.x, 11, archPillar.z);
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
  scene.add(createGround(), ...createPiers(), ...createArchSpan());
  for (const { name, x, z } of island.landmarks) scene.add(...createMarker(name, x, z));
}
