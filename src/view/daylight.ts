import * as THREE from 'three';
import { degrees, smooth } from '../angles';
import type { CruiseState } from '../cruise/cruise';
import { HOURS_IN_DAY as HOURS } from '../cruise/day';

/** How everything is lit at one time of day. Colours are as in a paint program. */
interface Light {
  /** The sky at the horizon, away from the sun and towards it. */
  readonly horizon: number;
  readonly sunnyHorizon: number;
  /** The sky a little above the horizon, and overhead. */
  readonly lowSky: number;
  readonly highSky: number;
  /** The glow around the sun. */
  readonly glow: number;
  /** What distant land fades into. */
  readonly haze: number;
  readonly litCloud: number;
  readonly shadedCloud: number;
  /** The direct light of the sun or moon, and how strong it is once that stands clear of the horizon. */
  readonly beam: number;
  readonly beamStrength: number;
  /** Soft light from the sky and back from the ground. */
  readonly fromSky: number;
  readonly fromGround: number;
  readonly softStrength: number;
  /** What the light does to the colours of the water, and to white foam and spray. */
  readonly onWater: number;
  readonly onWhite: number;
  /** The sparkle on the water. */
  readonly glint: number;
  /** 0 by day, 1 with all the stars out. */
  readonly stars: number;
}

const NIGHT: Light = {
  horizon: 0x4a6c9e, sunnyHorizon: 0x4a6c9e, lowSky: 0x2b4c86, highSky: 0x122a5c, glow: 0x000000, haze: 0x43639a,
  litCloud: 0x8ba4cd, shadedCloud: 0x34507f, beam: 0xb4ccff, beamStrength: 1.7, fromSky: 0x7fa2e0, fromGround: 0x46566c,
  softStrength: 1.35, onWater: 0x6c8cbc, onWhite: 0xa9c0e6, glint: 0x8ea6d6, stars: 1,
};

/** The day from hour to hour. In between, one light turns gradually into the next. */
const DAY: ReadonlyArray<Light & { readonly hour: number }> = [
  { hour: 3.4, ...NIGHT },
  {
    hour: 4.6, horizon: 0x6472a6, sunnyHorizon: 0xd9949a, lowSky: 0x6f7fb4, highSky: 0x30457f, glow: 0x4a2030, haze: 0x8488ae,
    litCloud: 0xb59fbe, shadedCloud: 0x5a6694, beam: 0xc0c4ee, beamStrength: 1.5, fromSky: 0x95a4d4, fromGround: 0x5c5c70,
    softStrength: 1.35, onWater: 0x8c9cc4, onWhite: 0xbcc4e0, glint: 0x98a4d0, stars: 0.3,
  },
  {
    hour: 5.6, horizon: 0xc3b4cc, sunnyHorizon: 0xffb287, lowSky: 0xb4b0d0, highSky: 0x5474b0, glow: 0x9c5838, haze: 0xd4bcb8,
    litCloud: 0xffc0a0, shadedCloud: 0x9489ac, beam: 0xffb48a, beamStrength: 2.4, fromSky: 0xc0b8d8, fromGround: 0x80727a,
    softStrength: 1.4, onWater: 0xd2c6d6, onWhite: 0xe8d4d8, glint: 0xffb088, stars: 0,
  },
  {
    hour: 7.2, horizon: 0xd6e3ea, sunnyHorizon: 0xffdfb6, lowSky: 0x9ac9e4, highSky: 0x387fc2, glow: 0x947852, haze: 0xdfe0dc,
    litCloud: 0xffeed6, shadedCloud: 0xb6bfd4, beam: 0xffdaa8, beamStrength: 3.2, fromSky: 0xc0d8f0, fromGround: 0x988c6a,
    softStrength: 1.35, onWater: 0xffffff, onWhite: 0xffffff, glint: 0xffdca4, stars: 0,
  },
  {
    hour: 13, horizon: 0xd6ebf2, sunnyHorizon: 0xe4f0ee, lowSky: 0x86c5ea, highSky: 0x2674c4, glow: 0x6c6450, haze: 0xdbe8ec,
    litCloud: 0xffffff, shadedCloud: 0xbccadb, beam: 0xfff0d6, beamStrength: 3.5, fromSky: 0xc4e0f8, fromGround: 0x9a9470,
    softStrength: 1.4, onWater: 0xffffff, onWhite: 0xffffff, glint: 0xfff0d0, stars: 0,
  },
  {
    // The light a cruise begins in.
    hour: 17, horizon: 0xd3e4ea, sunnyHorizon: 0xffe3b8, lowSky: 0x8fc4e2, highSky: 0x2f7cc0, glow: 0xa07848, haze: 0xd9e3e4,
    litCloud: 0xfff1da, shadedCloud: 0xb9c3d4, beam: 0xffdcab, beamStrength: 3.4, fromSky: 0xbcd9f2, fromGround: 0x9a8f6a,
    softStrength: 1.35, onWater: 0xffffff, onWhite: 0xffffff, glint: 0xffd9a0, stars: 0,
  },
  {
    hour: 19.3, horizon: 0xd6d0da, sunnyHorizon: 0xffc584, lowSky: 0xa8bcd8, highSky: 0x4678b6, glow: 0xb87038, haze: 0xe4d0be,
    litCloud: 0xffd6a4, shadedCloud: 0xaaa2bc, beam: 0xffb670, beamStrength: 3.3, fromSky: 0xc4c8e4, fromGround: 0x90806a,
    softStrength: 1.35, onWater: 0xfaf0ea, onWhite: 0xfff2e4, glint: 0xffb868, stars: 0,
  },
  {
    hour: 20.5, horizon: 0xb8a0bc, sunnyHorizon: 0xff9052, lowSky: 0xb894b4, highSky: 0x465c96, glow: 0xc05c2c, haze: 0xcfa8a6,
    litCloud: 0xffa480, shadedCloud: 0x8c789a, beam: 0xff9058, beamStrength: 2.6, fromSky: 0xbca8cc, fromGround: 0x78666e,
    softStrength: 1.4, onWater: 0xc8b6c8, onWhite: 0xe6ccd2, glint: 0xff8848, stars: 0,
  },
  {
    hour: 21.4, horizon: 0x5c6699, sunnyHorizon: 0xc87880, lowSky: 0x5c669e, highSky: 0x283a70, glow: 0x5c2430, haze: 0x72749e,
    litCloud: 0x9a8bb2, shadedCloud: 0x4c5486, beam: 0xb0bcf0, beamStrength: 1.5, fromSky: 0x8c9ad2, fromGround: 0x545470,
    softStrength: 1.35, onWater: 0x8090b8, onWhite: 0xb4bcdc, glint: 0x8c9ccc, stars: 0.35,
  },
  { hour: 22.8, ...NIGHT },
];

type Tone = Exclude<keyof Light, 'beamStrength' | 'softStrength' | 'stars'>;
const STRENGTHS = ['beamStrength', 'softStrength', 'stars'] as const;
const TONES = (Object.keys(NIGHT) as (keyof Light)[]).filter(
  (name): name is Tone => !(STRENGTHS as readonly string[]).includes(name),
);
const PAINTED_DAY = DAY.map((light) => ({
  hour: light.hour,
  strengths: STRENGTHS.map((name) => light[name]),
  tones: TONES.map((name) => new THREE.Color(light[name])),
}));

/** A direction from the compass bearing in degrees and the sine of the height above the horizon. */
function pointTowards(target: THREE.Vector3, bearing: number, up: number) {
  const level = Math.sqrt(1 - up ** 2);
  return target.set(Math.sin(degrees(bearing)) * level, up, -Math.cos(degrees(bearing)) * level);
}

/** Hours from `noon` to `hour`, the short way round: -12 to 12. */
const hoursFrom = (noon: number, hour: number) => ((hour - noon + 1.5 * HOURS) % HOURS) - HOURS / 2;

/** The sun is highest in the south at 13:00. It rises in the east-north-east at 5:30 and sets at 20:30. */
function placeSun(sun: THREE.Vector3, hour: number) {
  const past = hoursFrom(13, hour);
  pointTowards(sun, 180 + past * 13.75, 0.187 + 0.489 * Math.cos((past / HOURS) * Math.PI * 2));
}

/** The moon is always full, and is up all night. It stays low enough to be seen, and is highest in the south at 1:00. */
function placeMoon(moon: THREE.Vector3, hour: number) {
  const past = hoursFrom(1, hour);
  pointTowards(moon, 180 + past * 15, -0.025 + 0.35 * Math.cos((past / HOURS) * Math.PI * 2));
}

/** The light of the moment, for everything that is drawn. The shaders share its `uniforms`. */
export function createDaylight() {
  const tones = Object.fromEntries(TONES.map((name) => [name, new THREE.Color()])) as Record<Tone, THREE.Color>;
  const sun = new THREE.Vector3();
  const moon = new THREE.Vector3();
  /** Towards whichever of the sun and the moon now lights the scene. */
  const lamp = new THREE.Vector3();
  const uniforms = {
    uSun: { value: sun },
    uMoon: { value: moon },
    uLamp: { value: lamp },
    /** 0 while the lamp changes over between the sun and the moon, 1 when it stands clear of the horizon. */
    uLampShine: { value: 0 },
    /** How dark shadows are, from 0 to 1. Those of a low sun or moon are faint, as the sky lights them from every side. */
    uShadowStrength: { value: 0 },
    uStars: { value: 0 },
    uHorizon: { value: tones.horizon },
    uSunnyHorizon: { value: tones.sunnyHorizon },
    uLowSky: { value: tones.lowSky },
    uHighSky: { value: tones.highSky },
    uGlow: { value: tones.glow },
    uLitCloud: { value: tones.litCloud },
    uShadedCloud: { value: tones.shadedCloud },
    uGlint: { value: tones.glint },
    uOnWater: { value: tones.onWater },
    uOnWhite: { value: tones.onWhite },
  };
  const daylight = {
    uniforms,
    tones,
    lamp,
    beamStrength: 0,
    softStrength: 0,
    /** From 0 to 1 as people light their lamps, a little before sunset. */
    lampsOn: 0,
    update({ timeOfDay }: Pick<CruiseState, 'timeOfDay'>) {
      const next = PAINTED_DAY.findIndex(({ hour }) => hour > timeOfDay);
      const to = PAINTED_DAY[Math.max(next, 0)]!;
      const from = PAINTED_DAY.at(Math.max(next, 0) - 1)!;
      const share = ((timeOfDay - from.hour + HOURS) % HOURS) / ((to.hour - from.hour + HOURS) % HOURS);
      TONES.forEach((name, i) => tones[name].lerpColors(from.tones[i]!, to.tones[i]!, share));
      const [beam, soft, stars] = STRENGTHS.map((_, i) => from.strengths[i]! + (to.strengths[i]! - from.strengths[i]!) * share);

      placeSun(sun, timeOfDay);
      placeMoon(moon, timeOfDay);
      const byDay = sun.y > 0;
      lamp.copy(byDay ? sun : moon);
      if (!byDay) {
        // The moon rises silver, even while the sky is still red.
        tones.beam.set(NIGHT.beam);
        tones.glint.set(NIGHT.glint);
      }
      const shine = byDay ? smooth(sun.y / 0.2) : smooth(-sun.y / 0.12) * smooth(moon.y / 0.15);
      uniforms.uLampShine.value = shine;
      uniforms.uShadowStrength.value = 0.45 + 0.55 * smooth(lamp.y / 0.3);
      uniforms.uStars.value = stars!;
      daylight.beamStrength = beam! * shine;
      daylight.softStrength = soft!;
      daylight.lampsOn = smooth((0.13 - sun.y) / 0.13);
    },
  };
  return daylight;
}

export type Daylight = ReturnType<typeof createDaylight>;
