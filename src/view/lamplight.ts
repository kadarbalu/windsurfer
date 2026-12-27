import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Daylight } from './daylight';
import { GLASS } from './houses';
import { join, shade } from './shapes';

export const WARM = 0xffc46b;

/** A soft round glow, white in the middle and nothing at the edge. */
function createGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d')!;
  const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.15, 'rgba(255, 255, 255, 0.45)');
  glow.addColorStop(0.5, 'rgba(255, 255, 255, 0.12)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/** Light adds to what lies behind it, and haze must not add more. */
const createShine = () => ({
  color: WARM, map: createGlowTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false,
});

/** Soft glows around lamps, `size` metres across. */
export const createHalos = (lamps: readonly THREE.Vector3Like[], size: number) =>
  new THREE.Points(
    new THREE.BufferGeometry().setFromPoints(lamps.map(({ x, y, z }) => new THREE.Vector3(x, y, z))),
    new THREE.PointsMaterial({ ...createShine(), size }),
  );

/** The windows and street lamps that light up at dusk. `lamps` are the places of the bulbs, and `ground` is the height they shine on. */
export function createLamplight(panes: THREE.BufferGeometry[], lamps: readonly THREE.Vector3Like[], ground: number) {
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: WARM });
  const windows = new THREE.Mesh(join(...panes.map((pane) => shade(pane, GLASS))), glass);
  const bulbMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: WARM });
  const bulbs = new THREE.Mesh(
    join(...lamps.map(({ x, y, z }) => shade(new THREE.IcosahedronGeometry(0.2, 1).translate(x, y, z), 0xf2e8d2))),
    bulbMaterial,
  );

  const halos = createHalos(lamps, 5);
  const pools = new THREE.Mesh(
    mergeGeometries(
      lamps.map(({ x, z }) => new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2).translate(x, ground, z)),
    ),
    new THREE.MeshBasicMaterial(createShine()),
  );
  const glowing = [halos, pools];
  return {
    parts: [windows, bulbs, ...glowing],
    update({ lampsOn }: Daylight) {
      glass.emissiveIntensity = lampsOn * 0.95;
      bulbMaterial.emissiveIntensity = lampsOn * 1.6;
      for (const { material } of glowing) material.opacity = lampsOn * 0.8;
      for (const part of glowing) part.visible = lampsOn > 0;
    },
  };
}
