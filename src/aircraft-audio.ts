// Aircraft overhead (src/sky-life.ts): the rough buzz of a rotary or
// inline engine, a sawtooth and its firing beat through a low-pass, with
// noise for the propeller wash. `level` 0..1 from distance, `pitch` the
// Doppler ratio. Outside the voice budget, like the rain.
export class AircraftAudio {
  constructor(
    private context: AudioContext,
    private out: AudioNode,
    private noise: AudioBuffer,
  ) {}
  private bed?: { oscillators: OscillatorNode[]; gain: GainNode; wash: GainNode };
  hear(level: number, pitch = 1) {
    const c = this.context,
      t = c.currentTime;
    if (level < 0.004 && !this.bed) return;
    if (!this.bed) {
      const gain = c.createGain(),
        wash = c.createGain(),
        filter = c.createBiquadFilter();
      gain.gain.value = 0;
      filter.type = "lowpass";
      filter.frequency.value = 520;
      filter.Q.value = 0.9;
      const oscillators = [74, 37, 111.5].map((frequency, i) => {
        const o = c.createOscillator(),
          g = c.createGain();
        o.type = i === 1 ? "square" : "sawtooth";
        o.frequency.value = frequency;
        g.gain.value = [0.5, 0.25, 0.18][i];
        o.connect(g).connect(filter);
        o.start();
        return o;
      });
      const noise = c.createBufferSource(),
        band = c.createBiquadFilter();
      noise.buffer = this.noise;
      noise.loop = true;
      band.type = "bandpass";
      band.frequency.value = 900;
      band.Q.value = 0.7;
      wash.gain.value = 0.25;
      noise.connect(band).connect(wash).connect(gain);
      noise.start(t, Math.random() * 7);
      filter.connect(gain);
      gain.connect(this.out);
      this.bed = { oscillators: [...oscillators, noise as unknown as OscillatorNode], gain, wash };
    }
    const bed = this.bed;
    bed.gain.gain.setTargetAtTime(Math.min(2.4, level) * 0.11, t, level > 1 ? 0.12 : 0.4);
    [74, 37, 111.5].forEach((f, i) => bed.oscillators[i].frequency.setTargetAtTime(f * pitch, t, 0.3));
  }
  silence() {
    this.bed?.gain.gain.setValueAtTime(0, this.context.currentTime);
  }
}
