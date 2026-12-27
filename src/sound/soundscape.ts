import { clamp, smooth } from '../angles';
import type { CruiseState } from '../cruise/cruise';
import { PREVAILING_WIND } from '../cruise/wind';
import { createGulls } from './gulls';

const NOISE_SECONDS = 7;
/** A fast rig in the prevailing wind, in m/s. The sounds of speed are fullest here. */
const FULL_SPEED = 9;
/** How quickly the sounds follow the rig, so that nothing starts or stops abruptly. */
const FOLLOW_SECONDS = 0.25;
const PLANING_SECONDS = 0.4;
/** The sounds are adjusted this often. They glide from one setting to the next, so more would not be heard. */
const ADJUST_SECONDS = 0.1;

/** Even hiss, from which filters shape the wind and the water. */
function createNoise(context: BaseAudioContext) {
  const noise = context.createBuffer(1, NOISE_SECONDS * context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return noise;
}

/** The sounds of a cruise, made from filtered noise and simple tones, and played into `output`. */
export function createSoundscape(context: BaseAudioContext, output: AudioNode) {
  const noise = createNoise(context);
  // Lifts everything a little and holds back only the loudest peaks, so that the difference between gliding and planing stays.
  const mix = context.createDynamicsCompressor();
  mix.threshold.value = -8;
  mix.knee.value = 6;
  mix.ratio.value = 12;
  mix.connect(output);

  /** Endless noise through a filter, silent until its volume is set. */
  function hiss(type: BiquadFilterType, frequency: number, sharpness: number) {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = sharpness;
    const volume = context.createGain();
    volume.gain.value = 0;
    source.connect(filter).connect(volume).connect(mix);
    // Each starts elsewhere in the noise, so they don't sound like one.
    source.start(0, Math.random() * NOISE_SECONDS);
    return { filter, volume };
  }

  const wind = hiss('bandpass', 250, 0.6);
  /** The thin whistle of air past the mast and boom. */
  const whistle = hiss('bandpass', 700, 9);
  /** Water running along the board. */
  const rush = hiss('bandpass', 1100, 0.5);
  /** Spray flying off the board while it planes. */
  const spray = hiss('highpass', 2600, 0.3);
  /** Small waves lapping at the board. */
  const lapping = hiss('lowpass', 420, 1.5);

  // The lapping comes and goes: two slow waves of loudness that never line up for long.
  const lappingSwing = context.createGain();
  lappingSwing.gain.value = 0;
  for (const rate of [0.31, 0.47]) {
    const swing = context.createOscillator();
    swing.frequency.value = rate;
    swing.connect(lappingSwing);
    swing.start();
  }
  lappingSwing.connect(lapping.volume.gain);

  const gulls = createGulls(context, mix);
  let sinceAdjusted = ADJUST_SECONDS;

  const glide = (param: AudioParam, value: number, over = FOLLOW_SECONDS) =>
    param.setTargetAtTime(value, context.currentTime, over);

  return {
    /** Lets the sounds follow the cruise. Call it for every frame. */
    update({ speed, wind: { speed: windSpeed }, planing }: CruiseState, seconds: number) {
      const pace = clamp(speed / FULL_SPEED, 0, 1.2);
      const skimming = planing ? 1 : 0;
      gulls.update(seconds, 1 + 2 * pace + skimming);

      sinceAdjusted += seconds;
      if (sinceAdjusted < ADJUST_SECONDS) return;
      sinceAdjusted = 0;
      const breeze = windSpeed / PREVAILING_WIND.speed;
      glide(wind.volume.gain, (0.05 * breeze + 0.26 * pace ** 1.5) * (1 + 0.7 * skimming), PLANING_SECONDS);
      glide(wind.filter.frequency, 240 + 420 * pace + 160 * skimming, PLANING_SECONDS);
      glide(whistle.volume.gain, 0.3 * pace ** 3 * (1 + 0.6 * skimming), PLANING_SECONDS);
      glide(whistle.filter.frequency, 480 + 480 * pace * breeze);
      glide(rush.volume.gain, 0.1 * smooth(pace));
      glide(spray.volume.gain, 0.07 * skimming, PLANING_SECONDS);
      const lappingVolume = 0.09 * (1 - 0.5 * smooth(pace));
      glide(lapping.volume.gain, lappingVolume);
      glide(lappingSwing.gain, lappingVolume * 0.45);
    },
  };
}
