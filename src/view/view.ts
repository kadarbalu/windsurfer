import * as THREE from 'three';
import type { CruiseState } from '../cruise/cruise';
import { createChaseCamera } from './camera';
import { createLand } from './land';
import { createRig } from './rig';
import { createSea } from './sea';
import { createSky } from './sky';
import { createWake } from './wake';

/** Draws the cruise. It only ever reads the state it is given. */
export function createView(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  // Distant land fades into the horizon's haze.
  scene.fog = new THREE.Fog(0xcfe6ee, 500, 5000);
  const chase = createChaseCamera();
  const sky = createSky(scene);
  const sea = createSea(scene);
  createLand(scene);
  const wake = createWake(scene);
  const rig = createRig(scene);

  return {
    look: chase.look,
    /** The compass direction the player is looking in, in radians. */
    get direction() {
      return chase.direction;
    },
    resize(width: number, height: number, pixelRatio: number) {
      renderer.setPixelRatio(Math.min(pixelRatio, 2));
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
