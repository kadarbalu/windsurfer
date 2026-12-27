import * as THREE from 'three';
import { island } from '../cruise/island';
import { NOISE_GLSL, paint } from './glsl';
import { terracesAt } from './terraces';
import { villageAt } from './village';

const CELL = 3;

/** The land's surface, as a grid whose edge is pulled onto the shoreline so the coast is smooth. */
function createSurface() {
  const { west, east, north, south } = island.bounds;
  const columns = Math.ceil((east - west) / CELL);
  const rows = Math.ceil((south - north) / CELL);
  const positions = new Float32Array((columns + 1) * (rows + 1) * 3);
  /** How much each point is paved by the village and tilled for the terraces. */
  const uses = new Float32Array((columns + 1) * (rows + 1) * 2);
  const isLand = new Uint8Array((columns + 1) * (rows + 1));
  for (let i = 0; i < isLand.length; i++) {
    let x = west + (i % (columns + 1)) * CELL;
    let z = north + Math.floor(i / (columns + 1)) * CELL;
    let y = 0;
    const { distance, point } = island.nearestLand(x, z);
    if (Math.abs(distance) < CELL * 0.6) ({ x, z } = point);
    else if (distance < 0) {
      y = island.elevationAt(x, z);
      isLand[i] = 1;
      uses.set([villageAt(x, z, -distance), terracesAt(x, z, y)], i * 2);
    }
    positions.set([x, y, z], i * 3);
  }

  const indices: number[] = [];
  const addFace = (a: number, b: number, c: number) => {
    if (isLand[a] || isLand[b] || isLand[c]) indices.push(a, b, c);
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * (columns + 1) + column;
      addFace(i, i + columns + 1, i + 1);
      addFace(i + 1, i + columns + 1, i + columns + 2);
    }
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  surface.setAttribute('uses', new THREE.BufferAttribute(uses, 2));
  surface.setIndex(indices);
  surface.computeVertexNormals();
  return surface;
}

/** Sand by the water, grass above it, scrub on the hills and layered limestone where it is steep. */
const GROUND_GLSL = /* glsl */ `
  ${NOISE_GLSL}
  // How much the ground is paved is in uses.x, and how much it is tilled in uses.y.
  vec3 groundColour(vec3 p, vec3 normal, vec2 uses) {
    float broad = noise(p.xz * 0.035);
    float patchy = noise(p.xz * 0.16 + 5.0);
    float fine = noise(p.xz * 0.9);
    float grain = noise(p.xz * 5.0);

    vec3 sand = mix(${paint(0xf6e3b4)}, ${paint(0xe9cc92)}, patchy * 0.6 + grain * 0.25);
    sand = mix(${paint(0xc9a672)}, sand, smoothstep(0.12, 0.5, p.y + (fine - 0.5) * 0.12));
    vec3 grass = mix(${paint(0xb9b45c)}, ${paint(0x86a049)}, smoothstep(0.3, 0.7, broad));
    grass = mix(grass, ${paint(0xd6c274)}, smoothstep(0.62, 0.85, patchy) * 0.7);
    vec3 scrub = mix(${paint(0x6f9142)}, ${paint(0x4f7838)}, fine * 0.5 + broad * 0.5);
    vec3 plants = mix(grass, scrub, smoothstep(7.0, 34.0, p.y + (patchy - 0.5) * 22.0));
    plants *= 0.90 + 0.2 * fine;
    vec3 soft = mix(sand, plants, smoothstep(1.5, 2.3, p.y + (patchy - 0.5) * 1.5 + (fine - 0.5) * 0.5));

    // Layers of rock that dip and wander a little, with weathered streaks down the face.
    float layer = p.y * 0.55 + broad * 5.0 + noise(p.xz * 0.11) * 1.6;
    float bands = noise(vec2(layer * 1.7, 1.0)) * 0.6 + noise(vec2(layer * 5.0, 7.0)) * 0.4;
    float streaks = noise(vec2((p.x + p.z) * 0.8, p.y * 0.12));
    vec3 rock = mix(${paint(0xd9c5a0)}, ${paint(0xfffaea)}, smoothstep(0.25, 0.7, bands));
    rock = mix(rock, ${paint(0xc9b999)}, smoothstep(0.62, 0.9, streaks) * 0.5);
    rock = mix(${paint(0x7d705a)}, rock, smoothstep(0.2, 1.1, p.y + (fine - 0.5) * 0.6));

    float steep = (1.0 - smoothstep(0.70, 0.83, normal.y + (patchy - 0.5) * 0.16));
    vec3 wild = mix(soft, rock, steep);
    vec3 paving = mix(${paint(0xcdbd9c)}, ${paint(0xeadfc6)}, fine * 0.6 + grain * 0.4);
    vec3 tilled = mix(${paint(0x9c9a50)}, ${paint(0x8fa04c)}, smoothstep(0.35, 0.65, patchy)) * (0.92 + 0.16 * fine);
    float ragged = (fine - 0.5) * 0.5;
    wild = mix(wild, paving, smoothstep(0.35, 0.65, uses.x + ragged));
    return mix(wild, tilled, smoothstep(0.35, 0.65, uses.y + ragged) * 0.85);
  }
`;

/** Colours land by its height and slope. Shapes drawn with it need the `uses` attribute, 0 where the land is wild. */
export function createGroundMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uses;\nvarying vec3 vGround;\nvarying vec3 vGroundNormal;\nvarying vec2 vUses;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;\nvGroundNormal = normal;\nvUses = uses;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGround;\nvarying vec3 vGroundNormal;\nvarying vec2 vUses;\n${GROUND_GLSL}`)
      .replace(
        '#include <color_fragment>',
        'diffuseColor.rgb = groundColour(vGround, normalize(vGroundNormal), vUses);',
      );
  };
  return material;
}

export function createGround() {
  const ground = new THREE.Mesh(createSurface(), createGroundMaterial());
  ground.castShadow = ground.receiveShadow = true;
  return ground;
}
