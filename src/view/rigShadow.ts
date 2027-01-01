import * as THREE from 'three';
import type { Daylight } from './daylight';

/** Only what is on this layer casts the rig's shadow. */
const CASTERS = 1;
/** However they lean, no part of the rig and windsurfer is further than `REACH` metres from a point `MIDDLE` metres above the board. */
const REACH = 3.1;
const MIDDLE = 1.9;
/** How many pixels wide and high the map is. */
const MAP_SIZE = 1024;
/** The coarsest copy of the map that is used, where each pixel is 19 centimetres wide. */
const COARSEST = 5;
/** In this even coarser copy a pixel is wide enough to notice anything that the softest edge can reach. */
const SEARCHED = COARSEST + 2;
/** How wide the shadow's edge is close behind the rig, and how much wider it gets with each metre, in metres. */
const EDGE = 0.025;
const EDGE_WIDENS = 0.025;
/** The shadow of a low sun or moon fades out between these distances behind the rig, in metres. */
const FADES_FROM = 18;
const GONE_AT = 45;
/** How much of the light the sail's clear window keeps back. Its cloth lets hardly any straight through. */
const FILM_COVER = 0.2;
/** How far in front of a surface the rig's shadow on itself is looked up, in metres, so that nothing shades itself. */
const CLEAR_OF_SURFACE = 0.02;
const CLEAR_TOWARDS_LAMP = 0.012;

/** How much of the brightness of foam the rig's shadow takes away. */
export const SHADED_FOAM = 0.35;

const float = (n: number) => n.toFixed(5);

/** GLSL giving how much of the sun's or moon's light the rig keeps from a point outside it, from 0 to 1. */
export const RIG_SHADE_GLSL = /* glsl */ `
  uniform mat4 uRigShadowPlace;
  uniform float uShadowStrength;
  uniform sampler2D uRigCover;
  float rigShade(vec3 world) {
    vec3 at = (uRigShadowPlace * vec4(world, 1.0)).xyz;
    if (at.z < 0.0 || any(greaterThan(abs(at.xy - 0.5), vec2(0.5)))) return 0.0;
    vec2 widely = textureLod(uRigCover, at.xy, ${float(SEARCHED)}).rg;
    if (widely.r <= 0.0) return 0.0;
    // How much of the light is covered around here, and how far away on average by what covers it. What is further
    // aside counts a little, so that there is an answer all the way to the end of the soft edge.
    vec2 around = textureLod(uRigCover, at.xy, ${float(COARSEST)}).rg + 0.02 * widely;
    float behind = (at.z - around.g / around.r) * ${float(REACH * 2)};
    // The further the shadow falls, the softer it is.
    float edge = ${float(EDGE)} + ${float(EDGE_WIDENS)} * max(behind, 0.0);
    float coarse = clamp(log2(edge * ${float(MAP_SIZE / (REACH * 2))}), 0.0, ${float(COARSEST)});
    vec2 aside = vec2(0.6, 0.25) * exp2(coarse) / ${float(MAP_SIZE)};
    float cover = 0.25 * (
      textureLod(uRigCover, at.xy + aside, coarse).r + textureLod(uRigCover, at.xy - aside, coarse).r +
      textureLod(uRigCover, at.xy + vec2(-aside.y, aside.x), coarse).r +
      textureLod(uRigCover, at.xy + vec2(aside.y, -aside.x), coarse).r);
    // What is on the sunny side of the rig stays light.
    return uShadowStrength * cover * smoothstep(-0.25, 0.0, behind)
      * (1.0 - smoothstep(${float(FADES_FROM)}, ${float(GONE_AT)}, behind));
  }
`;

/** The same for a point on the rig or windsurfer. The map holds what is nearest to the lamp, so it is compared exactly. */
const OWN_SHADE_GLSL = /* glsl */ `
  uniform mat4 uRigShadowPlace;
  uniform float uShadowStrength;
  uniform vec3 uShadowLamp;
  uniform sampler2DShadow uRigDepth;
  float ownShade(vec3 world, vec3 normal) {
    world += normal * ${float(CLEAR_OF_SURFACE)} + uShadowLamp * ${float(CLEAR_TOWARDS_LAMP)};
    vec3 at = (uRigShadowPlace * vec4(world, 1.0)).xyz;
    float light = 0.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
      light += texture(uRigDepth, vec3(at.xy + vec2(x, y) * ${float(1.4 / MAP_SIZE)}, at.z));
    }
    return uShadowStrength * (1.0 - light / 9.0);
  }
`;

/** From the lamp's picture, which runs from -1 to 1, to a place on the map and a depth from 0 to 1. */
const TO_MAP = new THREE.Matrix4().makeTranslation(0.5, 0.5, 0.5).scale(new THREE.Vector3(0.5, 0.5, 0.5));

/**
 * The shadow of the rig and windsurfer. A small map of them, seen from the sun or moon, is drawn for every frame
 * and moves with them. It has to hold only the rig: whatever lies behind that is in its shadow, until that fades out far away.
 */
export function createRigShadow(daylight: Daylight) {
  const map = new THREE.WebGLRenderTarget(MAP_SIZE, MAP_SIZE, {
    format: THREE.RGFormat,
    type: THREE.HalfFloatType,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const depth = new THREE.DepthTexture(MAP_SIZE, MAP_SIZE, THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  map.depthTexture = depth;

  const uniforms = {
    uRigShadowPlace: { value: new THREE.Matrix4() },
    uShadowStrength: daylight.uniforms.uShadowStrength,
    uRigCover: { value: map.texture },
  };
  const ownUniforms = { ...uniforms, uShadowLamp: daylight.uniforms.uLamp, uRigDepth: { value: depth } };

  const lampCamera = new THREE.OrthographicCamera(-REACH, REACH, REACH, -REACH, 0, REACH * 2);
  lampCamera.layers.set(CASTERS);
  const middle = new THREE.Vector3();
  // Cover, and depth times cover. Both are 0 elsewhere, so that coarser copies average them rightly.
  const silhouette = new THREE.ShaderMaterial({
    uniforms: { uCover: { value: 1 } },
    side: THREE.DoubleSide,
    blending: THREE.NoBlending,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uCover;
      void main() {
        gl_FragColor = vec4(uCover, uCover * gl_FragCoord.z, 0.0, 1.0);
      }
    `,
  });
  // Drawn first and without depth, so that whatever else is in the light's way replaces it.
  const clearSilhouette = silhouette.clone();
  clearSilhouette.uniforms.uCover!.value = FILM_COVER;
  clearSilhouette.depthWrite = false;
  clearSilhouette.allowOverride = false;

  /** Lets `shade` take away from the direct light on a material. */
  function shadeMaterial(material: THREE.Material, glsl: string, shade: string, needed: typeof uniforms) {
    const { onBeforeCompile } = material;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      onBeforeCompile.call(material, shader, renderer);
      Object.assign(shader.uniforms, needed);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vShadedAt;')
        .replace(
          '#include <project_vertex>',
          /* glsl */ `#include <project_vertex>
          vec4 shadedAt = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            shadedAt = instanceMatrix * shadedAt;
          #endif
          vShadedAt = (modelMatrix * shadedAt).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vShadedAt;\n${glsl}`)
        .replace(
          '#include <lights_fragment_begin>',
          THREE.ShaderChunk.lights_fragment_begin.replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            `$&\ndirectLight.color *= 1.0 - ${shade};`,
          ),
        );
    };
    // Otherwise materials that were changed differently before would share one shader.
    material.customProgramCacheKey = () => `${shade} ${key}`;
  }

  return {
    /** For shaders that use `RIG_SHADE_GLSL`. */
    uniforms,
    /** Lets the shadow fall on something apart from the rig. */
    fallOn(material: THREE.Material) {
      shadeMaterial(material, RIG_SHADE_GLSL, 'rigShade(vShadedAt)', uniforms);
    },
    /**
     * Lets the parts of the rig cast the shadow, and catch it from each other. The parts that are
     * `underwater` cast none. The `clear` one casts a faint one outside the rig, and none on it, where it would hardly show.
     */
    castBy(rig: THREE.Object3D, { underwater, clear }: { underwater: readonly THREE.Object3D[]; clear: THREE.Mesh }) {
      const materials = new Set<THREE.Material>();
      rig.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        if (!underwater.includes(part) && part !== clear) part.layers.enable(CASTERS);
        materials.add(part.material);
      });
      const faint = new THREE.Mesh(clear.geometry, clearSilhouette);
      faint.layers.set(CASTERS);
      faint.renderOrder = -1;
      clear.add(faint);
      const shade = 'ownShade(vShadedAt, inverseTransformDirection(normal, viewMatrix))';
      for (const material of materials) shadeMaterial(material, OWN_SHADE_GLSL, shade, ownUniforms);
    },
    /** Draws the map anew, once the rig is in its place for this frame. */
    draw(renderer: THREE.WebGLRenderer, rig: THREE.Scene) {
      rig.updateMatrix();
      middle.set(0, MIDDLE, 0).applyMatrix4(rig.matrix);
      lampCamera.position.copy(middle).addScaledVector(daylight.lamp, REACH);
      lampCamera.lookAt(middle);
      lampCamera.updateMatrixWorld();
      uniforms.uRigShadowPlace.value
        .multiplyMatrices(TO_MAP, lampCamera.projectionMatrix)
        .multiply(lampCamera.matrixWorldInverse);
      rig.overrideMaterial = silhouette;
      renderer.setRenderTarget(map);
      renderer.render(rig, lampCamera);
      renderer.setRenderTarget(null);
      rig.overrideMaterial = null;
      // This belongs to the same frame as the picture. Otherwise the body's bones would be sent to the graphics card
      // twice, which takes longer than drawing the whole map.
      renderer.info.render.frame--;
    },
  };
}

export type RigShadow = ReturnType<typeof createRigShadow>;
