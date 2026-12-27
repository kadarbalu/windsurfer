/** Seconds of quiet between one gull's calls and the next. */
const SHORTEST_QUIET = 9;
const LONGEST_QUIET = 26;
const FIRST_CALL_AFTER = 4;

const between = (low: number, high: number) => low + Math.random() * (high - low);

/** Gulls that call now and then, from near and far and from either side. */
export function createGulls(context: BaseAudioContext, output: AudioNode) {
  let quiet = FIRST_CALL_AFTER;

  /** One falling "kee-ow", with the rasp of a gull's voice. */
  function cry(at: number, length: number, pitch: number, voice: AudioNode) {
    const throat = context.createOscillator();
    throat.type = 'sawtooth';
    throat.frequency.setValueAtTime(pitch * 0.72, at);
    throat.frequency.exponentialRampToValueAtTime(pitch, at + length * 0.22);
    throat.frequency.setValueAtTime(pitch, at + length * 0.4);
    throat.frequency.exponentialRampToValueAtTime(pitch * 0.62, at + length);
    const rasp = context.createOscillator();
    rasp.frequency.value = between(38, 52);
    const raspDepth = context.createGain();
    raspDepth.gain.value = pitch * 0.035;
    rasp.connect(raspDepth).connect(throat.frequency);

    const volume = context.createGain();
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(1, at + length * 0.18);
    volume.gain.linearRampToValueAtTime(0.75, at + length * 0.5);
    volume.gain.linearRampToValueAtTime(0, at + length);
    throat.connect(volume).connect(voice);
    for (const tone of [throat, rasp]) {
      tone.start(at);
      tone.stop(at + length);
    }
    return throat;
  }

  /** A few cries in a row from one gull, the later ones shorter. */
  function call(loudness: number) {
    const beak = context.createBiquadFilter();
    beak.type = 'bandpass';
    beak.frequency.value = 1900;
    beak.Q.value = 1.4;
    const farness = context.createGain();
    farness.gain.value = between(0.1, 0.2) * loudness;
    const side = context.createStereoPanner();
    side.pan.value = between(-0.8, 0.8);
    beak.connect(farness).connect(side).connect(output);

    const pitch = between(1050, 1350);
    const cries = Math.floor(between(2, 6));
    let at = context.currentTime + 0.05;
    let last!: OscillatorNode;
    for (let i = 0; i < cries; i++) {
      const length = between(0.38, 0.52) * (1 - 0.07 * i);
      last = cry(at, length, pitch * between(0.96, 1.04), beak);
      at += length + between(0.06, 0.16);
    }
    last.onended = () => side.disconnect();
  }

  return {
    /** `loudness` is how much a gull raises its voice to be heard: 1 over still water. */
    update(seconds: number, loudness: number) {
      quiet -= seconds;
      if (quiet > 0) return;
      call(loudness);
      quiet = between(SHORTEST_QUIET, LONGEST_QUIET);
    },
  };
}
