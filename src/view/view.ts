import * as THREE from 'three';
import type { CruiseState } from '../cruise/cruise';
import { createChaseCamera } from './camera';
import { createLand } from './land';
import { createRig } from './rig';
import { createSea } from './sea';
import { createSky, HAZE } from './sky';
import { createWake } from './wake';

/** Pixels drawn per screen pixel at most. More costs a lot on laptops and is hard to see. */
const SHARPEST = 1.5;

/** Draws the cruise. It only ever reads the state it is given. */
export function createView(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  // Distant land fades into the horizon's haze.
  scene.fog = new THREE.Fog(HAZE, 400, 5000);
  const chase = createChaseCamera();
  const sky = createSky(scene);
  const sea = createSea(scene);
  createLand(scene);
  const wake = createWake(scene);
  const rig = createRig(scene);

  return {
    look: chase.look,
    /** What the last frame cost the graphics card. */
    get cost() {
      const { calls, triangles } = renderer.info.render;
      return { calls, triangles };
    },
    /** The compass direction the player is looking in, in radians. */
    get direction() {
      return chase.direction;
    },
    resize(width: number, height: number, pixelRatio: number) {
      renderer.setPixelRatio(Math.min(pixelRatio, SHARPEST));
      renderer.setSize(width, height, false);
      chase.camera.aspect = width / height;
      chase.camera.updateProjectionMatrix();
    },
    draw(state: CruiseState, seconds: number, looking: boolean) {
      sea.update(state, seconds);
      wake.update(state, seconds);
      rig.update(state, seconds);
      chase.update(state, seconds, looking);
      sky.update(chase.camera.position);
      renderer.render(scene, chase.camera);
    },
  };
}
