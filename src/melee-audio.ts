// Close-combat sounds (bayonet plan PR 2), synthesized like the rest of the
// battle audio, except the men: their grunts and breath are people's own where
// one is recorded (src/voice-bank.ts), and synthesized until then.
import type { BattleAudio } from "./battle-audio";
import type { V3 } from "./engine/vec";
import { cleanup, output } from "./charge-audio";

function noise(c: BaseAudioContext, seconds: number) {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// A short wordless voice: a buzzy throat through an "uh" formant pair, with a
// breath of noise, pitch falling. `pitch` in Hz, `length` in seconds.
function grunt(
  audio: BattleAudio,
  node: AudioNode,
  when: number,
  pitch: number,
  length: number,
  volume: number,
  nodes: AudioNode[],
  sources: AudioScheduledSourceNode[],
) {
  const c = audio.context;
  const throat = c.createOscillator(),
    low = c.createBiquadFilter(),
    high = c.createBiquadFilter(),
    env = c.createGain();
  throat.type = "sawtooth";
  throat.frequency.setValueAtTime(pitch * 1.15, when);
  throat.frequency.exponentialRampToValueAtTime(pitch * 0.8, when + length);
  low.type = high.type = "bandpass";
  low.frequency.value = 560;
  high.frequency.value = 1050;
  low.Q.value = high.Q.value = 5;
  env.gain.setValueAtTime(0.0001, when);
  env.gain.exponentialRampToValueAtTime(volume, when + 0.025);
  env.gain.exponentialRampToValueAtTime(0.0001, when + length);
  throat.connect(low).connect(env);
  throat.connect(high).connect(env);
  const breath = c.createBufferSource(),
    band = c.createBiquadFilter(),
    air = c.createGain();
  breath.buffer = noise(c, length);
  band.type = "bandpass";
  band.frequency.value = 1400;
  band.Q.value = 0.8;
  air.gain.setValueAtTime(volume * 0.5, when);
  air.gain.exponentialRampToValueAtTime(0.0001, when + length);
  breath.connect(band).connect(air).connect(node);
  env.connect(node);
  throat.start(when);
  throat.stop(when + length);
  breath.start(when);
  sources.push(throat, breath);
  nodes.push(low, high, env, band, air);
}

// The thrust or butt-stroke: a cloth-and-steel whoosh, the sling rattling,
// and the man's own exhale as he drives it in. `at` null plays it as yours.
export function playThrust(audio: BattleAudio, at: V3 | null, butt: boolean, volume = 0.09, actor = 0) {
  if (!audio.live) return;
  const c = audio.context,
    now = c.currentTime + 0.005;
  const { node, extra } = output(audio, at, 6);
  const sources: AudioScheduledSourceNode[] = [],
    nodes: AudioNode[] = [...extra];
  const swish = c.createBufferSource(),
    band = c.createBiquadFilter(),
    env = c.createGain();
  swish.buffer = noise(c, 0.3);
  band.type = "bandpass";
  band.Q.value = 1.6;
  band.frequency.setValueAtTime(butt ? 500 : 700, now);
  band.frequency.exponentialRampToValueAtTime(butt ? 1400 : 2600, now + 0.18);
  env.gain.setValueAtTime(0.0001, now);
  env.gain.exponentialRampToValueAtTime(volume, now + 0.12);
  env.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
  swish.connect(band).connect(env).connect(node);
  swish.start(now);
  sources.push(swish);
  nodes.push(band, env);
  // Sling swivel and bayonet rattling in their fittings.
  for (let i = 0; i < 3; i++) {
    const click = c.createBufferSource(),
      ring = c.createBiquadFilter(),
      level = c.createGain(),
      when = now + 0.03 + i * 0.045;
    click.buffer = noise(c, 0.012);
    ring.type = "bandpass";
    ring.frequency.value = 3200 + i * 450;
    ring.Q.value = 9;
    level.gain.value = volume * 0.5;
    click.connect(ring).connect(level).connect(node);
    click.start(when);
    sources.push(click);
    nodes.push(ring, level);
  }
  if (!audio.men.say({ sound: "heave", actor, at, distance: at ? audio.far(at) : 0, volume: volume * 3 }))
    grunt(audio, node, now + 0.05, butt ? 120 : 135, 0.2, volume * 0.55, nodes, sources);
  cleanup(sources, nodes);
}

// The blow landing: a blade's dull, wet thud into a body, or the crack of a
// rifle butt, and the struck man's choked wordless grunt.
export function playBladeHit(audio: BattleAudio, at: V3 | null, butt: boolean, killed: boolean, volume = 0.16, straw = false, struck = 1) {
  if (!audio.live) return;
  const c = audio.context,
    now = c.currentTime + 0.005;
  const { node, extra } = output(audio, at, 6);
  const sources: AudioScheduledSourceNode[] = [],
    nodes: AudioNode[] = [...extra];
  const body = c.createOscillator(),
    bodyEnv = c.createGain();
  body.type = "sine";
  body.frequency.setValueAtTime(butt ? 140 : 85, now);
  body.frequency.exponentialRampToValueAtTime(butt ? 70 : 45, now + 0.14);
  bodyEnv.gain.setValueAtTime(0.0001, now);
  bodyEnv.gain.exponentialRampToValueAtTime(volume, now + 0.008);
  bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  body.connect(bodyEnv).connect(node);
  body.start(now);
  body.stop(now + 0.2);
  sources.push(body);
  nodes.push(bodyEnv);
  const hit = c.createBufferSource(),
    shape = c.createBiquadFilter(),
    wood = c.createBiquadFilter(),
    hitEnv = c.createGain();
  hit.buffer = noise(c, 0.12);
  shape.type = butt ? "bandpass" : "lowpass";
  shape.frequency.value = butt ? 2200 : 900;
  shape.Q.value = butt ? 3 : 0.7;
  wood.type = "peaking";
  wood.frequency.value = butt ? 620 : 300;
  wood.gain.value = butt ? 9 : 5;
  hitEnv.gain.setValueAtTime(volume * (butt ? 0.9 : 0.7), now);
  hitEnv.gain.exponentialRampToValueAtTime(0.0001, now + (butt ? 0.06 : 0.11));
  hit.connect(shape).connect(wood).connect(hitEnv).connect(node);
  hit.start(now);
  sources.push(hit);
  nodes.push(shape, wood, hitEnv);
  if (straw) {
    // A straw sack: a dry crunch and rustle of straw, and no voice.
    const rustle = c.createBufferSource(),
      dry = c.createBiquadFilter(),
      rustleEnv = c.createGain();
    rustle.buffer = noise(c, 0.3);
    dry.type = "highpass";
    dry.frequency.value = 2600;
    rustleEnv.gain.setValueAtTime(volume * 0.5, now + 0.01);
    rustleEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    rustle.connect(dry).connect(rustleEnv).connect(node);
    rustle.start(now + 0.01);
    sources.push(rustle);
    nodes.push(dry, rustleEnv);
  } else {
    // The struck man: a choked grunt, longer and lower when it kills him.
    if (!audio.men.say({ sound: "hit", actor: struck, at, distance: at ? audio.far(at) : 0, volume: volume * 3, delay: 0.04 }))
      grunt(audio, node, now + 0.04, killed ? 150 : 175, killed ? 0.42 : 0.24, volume * 0.45, nodes, sources);
  }
  cleanup(sources, nodes);
}

// A charger's heavy breath, in and out: `effort` 0 fresh to 1 spent.
export function playBreath(audio: BattleAudio, effort: number, volume = 0.05, actor = 0) {
  if (!audio.live) return;
  if (audio.men.say({ sound: "breath", actor, at: null, volume: volume * (4 + effort * 4) })) return;
  const c = audio.context,
    now = c.currentTime + 0.005;
  const { node, extra } = output(audio, null, 1);
  const sources: AudioScheduledSourceNode[] = [],
    nodes: AudioNode[] = [...extra];
  const level = volume * (0.6 + effort * 0.6);
  for (const [at, length, pitch] of [
    [0, 0.16, 900],
    [0.2, 0.22, 650],
  ] as const) {
    const air = c.createBufferSource(),
      band = c.createBiquadFilter(),
      env = c.createGain(),
      when = now + at;
    air.buffer = noise(c, length);
    band.type = "bandpass";
    band.frequency.value = pitch + effort * 250;
    band.Q.value = 1.2;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(level, when + length * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    air.connect(band).connect(env).connect(node);
    air.start(when);
    sources.push(air);
    nodes.push(band, env);
  }
  cleanup(sources, nodes);
}
