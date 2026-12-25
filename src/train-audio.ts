// The Railhead's engines and wagons (src/rolling-stock.ts), made in the page
// like every other sound here: a steam whistle, wheels over rail joints with
// the engine's beat, and buffers meeting one after another.
import type { BattleAudio } from "./battle-audio";
import { cleanup, output } from "./charge-audio";
import type { V3 } from "./engine/vec";

/** White noise of a second, kept for the page's life. */
const hiss = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(c: BaseAudioContext) {
  let buffer = hiss.get(c);
  if (!buffer) {
    buffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    hiss.set(c, buffer);
  }
  const source = c.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

/** Two blasts, long and short: three chimes a little out of tune, breathed through steam. */
export function playSteamWhistle(audio: BattleAudio, at: V3, volume = 0.11) {
  if (!audio.live) return;
  const c = audio.context,
    now = c.currentTime + 0.01,
    { node, extra } = output(audio, at, 18),
    env = c.createGain(),
    breath = c.createBiquadFilter(),
    air = c.createGain(),
    steam = noise(c);
  env.gain.setValueAtTime(0.0001, now);
  for (const [from, to] of [
    [0, 0.95],
    [1.15, 1.5],
  ]) {
    env.gain.setValueAtTime(0.0001, now + from);
    env.gain.exponentialRampToValueAtTime(volume, now + from + 0.09);
    env.gain.setValueAtTime(volume, now + to - 0.12);
    env.gain.exponentialRampToValueAtTime(0.0001, now + to);
  }
  const chimes = [622, 786, 935].map((pitch) => {
    const tone = c.createOscillator();
    tone.type = "triangle";
    // The pipe is flat until the steam is up.
    tone.frequency.setValueAtTime(pitch * 0.93, now);
    tone.frequency.linearRampToValueAtTime(pitch, now + 0.16);
    tone.connect(env);
    return tone;
  });
  breath.type = "bandpass";
  breath.frequency.value = 2300;
  breath.Q.value = 0.6;
  air.gain.value = 0.45;
  steam.connect(breath).connect(air).connect(env);
  env.connect(node);
  const sources = [...chimes, steam];
  for (const s of sources) {
    s.start(now);
    s.stop(now + 1.55);
  }
  cleanup(sources, [env, breath, air, ...extra]);
}

/** A rake or a trolley on the move for some seconds: a low rumble, joints clicking past, and the engine's beat. */
export function playRolling(audio: BattleAudio, at: V3, seconds: number, engine: boolean) {
  if (!audio.live) return;
  const c = audio.context,
    now = c.currentTime + 0.01,
    { node, extra } = output(audio, at, engine ? 9 : 4),
    rumble = noise(c),
    low = c.createBiquadFilter(),
    body = c.createGain(),
    level = engine ? 0.34 : 0.1;
  low.type = "lowpass";
  low.frequency.value = engine ? 170 : 420;
  body.gain.setValueAtTime(0.0001, now);
  body.gain.exponentialRampToValueAtTime(level, now + seconds * 0.35);
  body.gain.setValueAtTime(level, now + seconds * 0.6);
  body.gain.exponentialRampToValueAtTime(0.0001, now + seconds + 0.2);
  rumble.connect(low).connect(body).connect(node);
  // One more noise, opened in short strokes: chuffs for an engine, joints for a trolley.
  const strokes = noise(c),
    band = c.createBiquadFilter(),
    beat = c.createGain();
  band.type = "bandpass";
  band.frequency.value = engine ? 620 : 1900;
  band.Q.value = engine ? 0.7 : 3;
  beat.gain.setValueAtTime(0.0001, now);
  for (let t = 0.05, i = 0; t < seconds; i++) {
    // Quicker in the middle of the move, when it is going fastest.
    const pace = Math.sin((Math.PI * t) / seconds);
    beat.gain.setValueAtTime(0.0001, now + t);
    beat.gain.exponentialRampToValueAtTime((engine ? 0.3 : 0.09) * (i % 4 ? 0.75 : 1), now + t + 0.015);
    beat.gain.exponentialRampToValueAtTime(0.0001, now + t + (engine ? 0.17 : 0.06));
    t += engine ? 0.5 - 0.28 * pace : 0.55 - 0.2 * pace;
  }
  strokes.connect(band).connect(beat).connect(node);
  for (const s of [rumble, strokes]) {
    s.start(now);
    s.stop(now + seconds + 0.25);
  }
  cleanup([rumble, strokes], [low, body, band, beat, ...extra]);
}

/** Buffers meeting down the rake as it stops: four clanks, each a little quieter. */
export function playBuffers(audio: BattleAudio, at: V3, volume = 0.16) {
  if (!audio.live) return;
  const c = audio.context,
    now = c.currentTime + 0.01,
    { node, extra } = output(audio, at, 12),
    sources: AudioScheduledSourceNode[] = [],
    nodes: AudioNode[] = [...extra];
  for (let i = 0; i < 4; i++)
    for (const [pitch, share] of [
      [196, 1],
      [523, 0.5],
      [1370, 0.22],
    ]) {
      const tone = c.createOscillator(),
        env = c.createGain(),
        start = now + i * 0.13 + (i % 2) * 0.03,
        peak = volume * share * (1 - i * 0.18);
      tone.frequency.value = pitch * (1 + i * 0.03);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(peak, start + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
      tone.connect(env).connect(node);
      tone.start(start);
      tone.stop(start + 0.3);
      sources.push(tone);
      nodes.push(env);
    }
  cleanup(sources, nodes);
}

/** Wooden runners down a log track: a dry rasp over the rails, knocking on every sleeper, quicker as it gathers. */
export function playSledge(audio: BattleAudio, at: V3, seconds: number, own: boolean) {
  if (!audio.live) return;
  const c = audio.context,
    now = c.currentTime + 0.01,
    { node, extra } = output(audio, at, own ? 2 : 6),
    rasp = noise(c),
    band = c.createBiquadFilter(),
    body = c.createGain(),
    knocks = noise(c),
    wood = c.createBiquadFilter(),
    beat = c.createGain(),
    level = 0.07;
  band.type = "bandpass";
  band.frequency.value = 780;
  band.Q.value = 0.8;
  body.gain.setValueAtTime(0.0001, now);
  body.gain.exponentialRampToValueAtTime(level, now + 0.12);
  body.gain.setValueAtTime(level, now + seconds);
  body.gain.exponentialRampToValueAtTime(0.0001, now + seconds + 0.15);
  rasp.connect(band).connect(body).connect(node);
  wood.type = "bandpass";
  wood.frequency.value = 310;
  wood.Q.value = 4;
  beat.gain.setValueAtTime(0.0001, now);
  for (let t = 0.03, i = 0; t < seconds; i++) {
    beat.gain.setValueAtTime(0.0001, now + t);
    beat.gain.exponentialRampToValueAtTime(0.42 * (i % 3 ? 0.7 : 1), now + t + 0.008);
    beat.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.055);
    t += 0.085;
  }
  knocks.connect(wood).connect(beat).connect(node);
  for (const s of [rasp, knocks]) {
    s.start(now);
    s.stop(now + seconds + 0.2);
  }
  cleanup([rasp, knocks], [band, body, wood, beat, ...extra]);
}

/** A petrol generator for a while: a flat thudding beat over the hum of its dynamo. Played end to end it runs on. */
export function playGenerator(audio: BattleAudio, at: V3, seconds: number) {
  if (!audio.live) return;
  const c = audio.context,
    now = c.currentTime + 0.02,
    { node, extra } = output(audio, at, 5),
    hum = c.createOscillator(),
    whine = c.createOscillator(),
    body = c.createGain(),
    thud = noise(c),
    low = c.createBiquadFilter(),
    beat = c.createGain();
  hum.type = "triangle";
  hum.frequency.value = 100;
  whine.type = "sine";
  whine.frequency.value = 302;
  body.gain.setValueAtTime(0.0001, now);
  body.gain.linearRampToValueAtTime(0.045, now + 0.06);
  body.gain.setValueAtTime(0.045, now + seconds);
  body.gain.linearRampToValueAtTime(0.0001, now + seconds + 0.06);
  low.type = "lowpass";
  low.frequency.value = 210;
  beat.gain.setValueAtTime(0.0001, now);
  const strokes = Math.round(seconds * 9);
  for (let i = 0; i < strokes; i++) {
    const t = now + (i * seconds) / strokes;
    beat.gain.setValueAtTime(0.0001, t);
    beat.gain.exponentialRampToValueAtTime(i % 3 ? 0.42 : 0.6, t + 0.012);
    beat.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
  }
  for (const tone of [hum, whine]) tone.connect(body);
  body.connect(node);
  thud.connect(low).connect(beat).connect(node);
  for (const s of [hum, whine, thud]) {
    s.start(now);
    s.stop(now + seconds + 0.08);
  }
  cleanup([hum, whine, thud], [body, low, beat, ...extra]);
}

/** Everything the wagons of a battlefield do that can be heard. */
export function playTrain(audio: BattleAudio, sound: { kind: "whistle" | "roll" | "buffers"; at: V3; seconds: number; engine: boolean }) {
  if (sound.kind === "whistle") playSteamWhistle(audio, sound.at);
  else if (sound.kind === "roll") playRolling(audio, sound.at, sound.seconds, sound.engine);
  else playBuffers(audio, sound.at);
}
