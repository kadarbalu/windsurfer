import * as THREE from 'three';

/** How far the shirt moves in and out, in metres, in the water and more while planing. */
const RIPPLE = 0.004;
const PLANING_RIPPLE = 0.006;
/** How closely the folds follow each other up the body and across it, in radians per metre. */
const FOLDS_UP = 36;
const FOLDS_ACROSS = 42;

const { smoothstep } = THREE.MathUtils;

/** Makes the shirt's cloth ripple in the wind between the harness, at `low`, and the shoulders, at `high`. */
export function createRipple(shirt: readonly THREE.SkinnedMesh[], low: number, high: number) {
  const folds = { uTime: { value: 0 }, uRipple: { value: RIPPLE } };
  const at = new THREE.Vector3();
  for (const cloth of shirt) {
    const points = cloth.geometry.getAttribute('position');
    // How loose the cloth is, and where in the folds.
    const loose = new Float32Array(points.count * 2);
    for (let i = 0; i < points.count; i++) {
      const { x, y } = cloth.getVertexPosition(i, at).applyMatrix4(cloth.matrixWorld);
      const up = (y - low) / (high - low);
      // The sleeves lie still.
      loose[i * 2] = smoothstep(up, 0, 0.2) * (1 - smoothstep(up, 0.7, 1)) * (1 - smoothstep(Math.abs(x), 0.13, 0.18));
      loose[i * 2 + 1] = y * FOLDS_UP + x * FOLDS_ACROSS;
    }
    cloth.geometry.setAttribute('aLoose', new THREE.BufferAttribute(loose, 2));
    (cloth.material as THREE.Material).onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, folds);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform float uTime;
          uniform float uRipple;
          attribute vec2 aLoose;`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          /* glsl */ `#include <beginnormal_vertex>
          float fold = aLoose.y - uTime * 9.0;
          objectNormal -= uRipple * aLoose.x * cos(fold) * vec3(${FOLDS_ACROSS}.0, ${FOLDS_UP}.0, 0.0);`,
        )
        // Once the bones have moved it, it is measured in metres.
        .replace(
          '#include <skinning_vertex>',
          /* glsl */ `#include <skinning_vertex>
          transformed += normalize(objectNormal) * uRipple * aLoose.x * sin(fold);`,
        );
    };
  }
  /** `lift` is how far the board is up and planing, from 0 to 1. */
  return (time: number, lift: number) => {
    folds.uTime.value = time;
    folds.uRipple.value = RIPPLE + PLANING_RIPPLE * lift;
  };
}
