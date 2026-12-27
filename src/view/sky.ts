import * as THREE from 'three';

const SUN_DIRECTION = new THREE.Vector3(-0.55, 0.42, -0.72).normalize();

/** GLSL giving the sky's colour in a direction. The sea reflects the same sky. */
export const SKY_GLSL = /* glsl */ `
  const vec3 SUN = vec3(${SUN_DIRECTION.toArray().map((n) => n.toFixed(5)).join(', ')});
  vec3 skyColour(vec3 direction) {
    float height = max(direction.y, 0.0);
    vec3 colour = mix(vec3(0.80, 0.90, 0.93), vec3(0.42, 0.70, 0.90), smoothstep(0.0, 0.25, height));
    colour = mix(colour, vec3(0.14, 0.42, 0.76), smoothstep(0.2, 0.95, height));
    float towardsSun = max(dot(direction, SUN), 0.0);
    return colour + vec3(1.0, 0.86, 0.62) * (0.22 * pow(towardsSun, 8.0));
  }
`;

/** Adds the sky and the light it casts. */
export function createSky(scene: THREE.Scene) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDirection;
        ${SKY_GLSL}
        void main() {
          vec3 direction = normalize(vDirection);
          float disc = smoothstep(0.9993, 0.9997, dot(direction, SUN));
          gl_FragColor = vec4(mix(skyColour(direction), vec3(1.0, 0.98, 0.90), disc), 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  sun.position.copy(SUN_DIRECTION);
  scene.add(dome, sun, new THREE.HemisphereLight(0xcfe8f5, 0x2a7f95, 1.5));

  return {
    update(camera: THREE.Vector3) {
      dome.position.copy(camera);
    },
  };
}
