// Renders the landing page's soundscape (src/landing-sound.ts) offline, through
// its own voices and mix, for listening clips (tools/landing-audio-clip.mjs).
// Written against the class's inner workings on purpose, so the same page can
// render an older checkout for a before/after.
import * as landing from "../../src/landing-sound";

const rate = 48000;
type Any = Record<string, any>;

async function renderClip(seconds: number, near: number, seed: number) {
  const off = new OfflineAudioContext(2, Math.floor(rate * seconds), rate);
  (window as Any).AudioContext = function () {
    return off;
  };
  const s = new landing.LandingSoundscape(true) as unknown as Any;
  s.near = near;
  s.build();
  const mix = (landing as Any).landingMix ?? { master: 0.9, fadeIn: 0.9 };
  s.master.gain.setTargetAtTime(mix.master * 0.65, 0, mix.fadeIn);
  let k = seed;
  const dice = () => (k = (k * 1103515245 + 12345) >>> 0) / 4294967296;
  const events = new landing.SoundscapeScheduler(dice, 0).take(seconds - 1, near);
  for (const e of events) s[e.kind](e);
  if (typeof s.gust === "function") for (let t = 0; t < seconds; t += 0.25) s.gust(t);
  const out = await off.startRendering();
  const channels = [0, 1].map((c) => Array.from(out.getChannelData(c), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)));
  const counts: Record<string, number> = {};
  for (const e of events) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
  return { rate, channels, counts };
}
(window as Any).renderClip = renderClip;
