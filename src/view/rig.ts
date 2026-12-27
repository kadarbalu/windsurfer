import * as THREE from 'three';
import { clamp, degrees } from '../angles';
import type { CruiseState } from '../cruise/cruise';
import { Limb } from './limb';
import { createWindsurfer } from './windsurfer';

const DECK_HEIGHT = 0.12;
const MAST_FOOT = new THREE.Vector3(0, DECK_HEIGHT, -0.15);
const MAST_HEIGHT = 4.5;
const BOOM_HEIGHT = 1.35;
const BOOM_LENGTH = 1.95;
const FULL_LEAN = degrees(11);

function createBoard() {
  // Half the outline, nose first; the other half mirrors it.
  const outline = new THREE.Shape();
  outline.moveTo(0, 1.35);
  outline.bezierCurveTo(0.26, 1.2, 0.34, 0.55, 0.34, 0);
  outline.bezierCurveTo(0.34, -0.6, 0.27, -1.05, 0.19, -1.2);
  outline.lineTo(-0.19, -1.2);
  outline.bezierCurveTo(-0.27, -1.05, -0.34, -0.6, -0.34, 0);
  outline.bezierCurveTo(-0.34, 0.55, -0.26, 1.2, 0, 1.35);
  const hull = new THREE.ExtrudeGeometry(outline, {
    depth: 0.07,
    bevelSize: 0.03,
    bevelThickness: 0.025,
    bevelSegments: 3,
    curveSegments: 24,
  }).rotateX(-Math.PI / 2);
  // Lift the nose a little.
  const points = hull.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const towardsNose = Math.max(0, -points.getZ(i) - 0.4);
    points.setY(i, points.getY(i) + 0.17 * towardsNose ** 2);
  }
  hull.computeVertexNormals();
  return new THREE.Mesh(hull, new THREE.MeshStandardMaterial({ color: 0xfff6e6, roughness: 0.45 }));
}

/** The sail in its own frame: the mast stands at z = 0 and the boom runs along +z. */
function createSail() {
  const rows = 24;
  const columns = 10;
  const positions: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  const main = new THREE.Color(0xff5a36);
  const band = new THREE.Color(0xffc83d);
  const window = new THREE.Color(0xcdeff2);
  for (let row = 0; row <= rows; row++) {
    const up = row / rows;
    const height = 0.25 + up * (MAST_HEIGHT - 0.25);
    const width = 0.3 + 1.6 * Math.sin(Math.PI * Math.min(1, 0.18 + up * 0.82)) ** 0.75 * (1 - up * 0.45);
    for (let column = 0; column <= columns; column++) {
      const back = column / columns;
      const belly = 0.24 * Math.sin(Math.PI * back ** 0.75) * Math.sin(Math.PI * (0.12 + up * 0.8));
      positions.push(belly, height, back * width);
      const colour = up > 0.2 && up < 0.4 ? window : up > 0.55 && up < 0.7 ? band : main;
      colours.push(colour.r, colour.g, colour.b);
      if (row < rows && column < columns) {
        const at = row * (columns + 1) + column;
        indices.push(at, at + 1, at + columns + 1, at + 1, at + columns + 2, at + columns + 1);
      }
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  cloth.setIndex(indices);
  cloth.computeVertexNormals();
  return new THREE.Mesh(
    cloth,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.6,
      emissive: 0xffffff,
      emissiveIntensity: 0.04,
    }),
  );
}

/** The board, sail and windsurfer, placed from the state of the cruise. */
export function createRig(scene: THREE.Scene) {
  const rig = new THREE.Group();
  const swingingSail = new THREE.Group();
  swingingSail.position.copy(MAST_FOOT);
  const cloth = createSail();
  const carbon = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.5 });
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const mast = new Limb(0.025, carbon).stretch(at(0, 0, 0), at(0, MAST_HEIGHT, 0));
  const boom = [-1, 1].map((side) =>
    new Limb(0.018, carbon).stretch(at(side * 0.03, BOOM_HEIGHT, 0), at(side * 0.12, BOOM_HEIGHT, BOOM_LENGTH)),
  );
  swingingSail.add(cloth, mast, ...boom);
  const windsurfer = createWindsurfer();
  rig.add(createBoard(), swingingSail, windsurfer.figure);
  scene.add(rig);

  const hands = [new THREE.Vector3(), new THREE.Vector3()] as const;
  const windward = new THREE.Vector3();
  let time = 0;

  return {
    update(state: CruiseState, seconds: number) {
      time += seconds;
      rig.position.set(state.position.x, 0.03 * Math.sin(time * 1.7), state.position.z);
      rig.rotation.set(0.015 * Math.sin(time * 1.3), -state.heading, 0.02 * Math.sin(time * 1.1), 'YXZ');

      // -1 to 1: which side the sail is on, passing smoothly through the middle.
      const side = clamp(state.sailAngle / 0.2, -1, 1);
      const pull = clamp(state.speed / state.wind.speed, 0, 1);
      // Lean the sail and windsurfer against the wind.
      swingingSail.rotation.set(0, state.sailAngle, side * pull * FULL_LEAN, 'ZYX');
      cloth.scale.x = side * (0.35 + 0.65 * pull);
      swingingSail.updateMatrix();

      const letOut = clamp((Math.abs(state.sailAngle) - degrees(45)) / degrees(45), 0, 1);
      hands.forEach((hand, i) => {
        const alongBoom = 0.5 - 0.2 * letOut + i * (0.42 - 0.12 * letOut);
        hand.set(-side * 0.07, BOOM_HEIGHT, alongBoom).applyMatrix4(swingingSail.matrix);
      });
      windward.set(-Math.cos(state.sailAngle) * side, 0, Math.sin(state.sailAngle) * side);
      windsurfer.pose(hands, windward, pull);
    },
  };
}
