import { it, expect, vi, afterEach } from "vitest";
import { treeLandTime } from "./environment-effects";
import { BattleAudio, sampledRules, shotEcho } from "./battle-audio";
import type { SoundCue } from "./battlefield";
import { readFileSync } from "node:fs";
class Param {
  value = 0;
  ramps: { value: number; time: number }[] = [];
  starts: number[] = [];
  setValueAtTime(n: number) {
    this.starts.push(n);
    this.value = n;
  }
  exponentialRampToValueAtTime(n: number, time = 0) {
    this.value = n;
    this.ramps.push({ value: n, time });
  }
  setTargetAtTime(n: number) {
    this.value = n;
  }
  cancelScheduledValues() {}
}
class Node {
  gain = new Param();
  frequency = new Param();
  Q = new Param();
  playbackRate = new Param();
  positionX = new Param();
  positionY = new Param();
  positionZ = new Param();
  threshold = new Param();
  knee = new Param();
  ratio = new Param();
  attack = new Param();
  release = new Param();
  onended: (() => void) | null = null;
  disconnected = false;
  targets: Node[] = [];
  connect(n: Node) {
    this.targets.push(n);
    return n;
  }
  disconnect() {
    this.disconnected = true;
  }
  startedAt: number[] = [];
  buffer: unknown = null;
  start(at = 0) {
    this.startedAt.push(at);
  }
  stop() {}
}
class Context {
  currentTime = 0;
  sampleRate = 1000;
  destination = new Node();
  state = "suspended";
  nodes: Node[] = [];
  listener = {
    positionX: new Param(),
    positionY: new Param(),
    positionZ: new Param(),
    forwardX: new Param(),
    forwardY: new Param(),
    forwardZ: new Param(),
    upX: new Param(),
    upY: new Param(),
    upZ: new Param(),
  };
  node() {
    const n = new Node();
    this.nodes.push(n);
    return n;
  }
  createGain = () => this.node();
  createBiquadFilter = () => this.node();
  createDynamicsCompressor = () => this.node();
  createPanner = () => this.node();
  createBufferSource = () => this.node();
  createConvolver = () => this.node();
  oscillators = 0;
  createOscillator = () => {
    this.oscillators++;
    return this.node();
  };
  createMediaStreamDestination = () => Object.assign(this.node(), { stream: { gameAudio: true } });
  decodeAudioData(_data: ArrayBuffer) {
    return Promise.resolve({ duration: 0.8 });
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  suspend() {
    this.state = "suspended";
    return Promise.resolve();
  }
}
afterEach(() => vi.unstubAllGlobals());
// World, its gain, master, limiter, the ambience and battle mixes, the three stages that drop back (src/sound-focus.ts) and capture.
const persistent = 10;
function setup() {
  vi.stubGlobal("AudioContext", Context);
  const a = new BattleAudio();
  const c = a.context as unknown as Context;
  a.resume();
  return { a, c };
}
const cue: SoundCue = {
  kind: "rifle",
  at: { x: 10, y: 2, z: 3 },
  volume: 0.3,
  distance: 10,
  seed: 1,
};
it("sends Fort Vaux footsteps and shots to the room without echoing urgent cues", () => {
  const { a, c } = setup();
  const start = c.nodes.length;
  a.fortRoom({ passage: 1, cistern: 0, yard: 0 });
  const send = c.nodes[start];
  const [passage, cistern] = send.targets.map((room) => room.targets[0].targets[0]);
  expect(passage.gain.value).toBe(0.2);
  expect(cistern.gain.value).toBe(0);
  const play = (kind: SoundCue["kind"]) => {
    const first = c.nodes.length;
    a.play({ ...cue, kind });
    return c.nodes.slice(first).some((node) => node.targets.includes(send));
  };
  expect(play("rifle")).toBe(true);
  expect(play("concrete")).toBe(true);
  expect(play("whistle")).toBe(false);
  a.fortRoom({ passage: 0.5, cistern: 0.5, yard: 0 });
  expect(passage.gain.value).toBe(0.1);
  expect(cistern.gain.value).toBe(0.145);
  a.fortRoom({ passage: 0, cistern: 0, yard: 1 });
  expect(play("rifle")).toBe(false);
  const wind = c.nodes.find((node) => node.gain.value === 0.045)!;
  expect(wind).toBeDefined();
  a.reset();
  expect(wind.gain.value).toBe(0);
  expect(passage.gain.value).toBe(0);
  expect(cistern.gain.value).toBe(0);
});
it("uses unpitched forest layers, keeps background below the combat voice budget and cleans them up on pause/reset", () => {
  const { a, c } = setup();
  for (const kind of ["leaves", "forestWind", "forestCreak", "branchSnap", "distantBattle"] as const)
    a.play({ ...cue, kind, local: kind === "forestWind" });
  expect(c.oscillators).toBe(0);
  expect(a.stats.byKind.leaves).toBe(1);
  expect(a.stats.byKind.forestWind).toBe(1);
  expect(c.nodes.some((n) => n.frequency.value === 850)).toBe(true);
  expect(c.nodes.some((n) => n.gain.ramps.some((r) => r.time === 1.2 && r.value === 0.3))).toBe(true);
  a.pause();
  expect(c.state).toBe("suspended");
  expect(c.nodes.filter((n) => n.onended)).toHaveLength(0);
  a.resume();
  a.reset();
  for (let i = 0; i < 28; i++) a.play(cue);
  a.play({ ...cue, kind: "forestWind", local: true });
  expect(a.stats.byKind.forestWind ?? 0).toBe(0);
  expect(a.stats.dropped).toBe(1);
  a.play({ ...cue, kind: "artillery" });
  expect(a.stats.byKind.artillery).toBe(1);
  a.reset();
  expect(c.nodes.filter((n) => n.onended)).toHaveLength(0);
});
it("gives service rifles a deeper report and uses short unpitched bolt and clip mechanisms", () => {
  const { a, c } = setup();
  a.play({ ...cue, kind: "serviceRifle", local: true });
  expect(c.nodes.some((n) => n.frequency.starts.includes(95))).toBe(true);
  expect(a.stats.byKind.serviceRifle).toBe(1);
  const pitched = c.oscillators;
  a.play({ ...cue, kind: "bolt", local: true });
  a.play({ ...cue, kind: "clip", local: true });
  expect(c.oscillators).toBe(pitched);
  expect(a.stats.byKind.bolt).toBe(1);
  expect(a.stats.byKind.clip).toBe(1);
  expect(c.nodes.some((n) => n.frequency.value === 1800)).toBe(true);
  expect(c.nodes.some((n) => n.frequency.value === 2800)).toBe(true);
});
it("keeps the ever-present mud footstep soft and dull next to harder surfaces", () => {
  const peak = (kind: "mud" | "concrete") => {
    const { a, c } = setup();
    a.play({ ...cue, kind, volume: 0.11, local: true });
    const envelope = c.nodes.find((n) => n.gain.ramps.length > 1)!;
    const top = envelope.gain.ramps.reduce((m, r) => (r.value > m.value ? r : m));
    return { top, cutoff: Math.min(...c.nodes.filter((n) => n.frequency.value > 0).map((n) => n.frequency.value)) };
  };
  const mud = peak("mud"),
    concrete = peak("concrete");
  expect(mud.top.value).toBeLessThanOrEqual(concrete.top.value * 0.5);
  expect(mud.top.time).toBeGreaterThan(concrete.top.time);
  expect(mud.cutoff).toBeLessThan(500);
});
it("gives falling timber creaks as it leans, then a delayed landing thud, without a pitched oscillator", () => {
  const { a, c } = setup();
  a.play({ ...cue, kind: "timber", local: true });
  expect(c.oscillators).toBe(0);
  const envelope = c.nodes.find((n) =>
    n.gain.ramps.some((p) => p.time > treeLandTime - 0.05 && p.time < treeLandTime + 0.05 && p.value > 0.2),
  )!;
  expect(envelope).toBeDefined();
  // Creaks while it hangs, quiet between them, before the crash.
  const before = envelope.gain.ramps.filter((p) => p.time > 0.1 && p.time < treeLandTime - 0.1);
  const crash = Math.max(...envelope.gain.ramps.map((p) => p.value));
  expect(before.some((p) => p.value < crash * 0.15)).toBe(true);
  expect(before.filter((p) => p.value > crash * 0.3).length).toBeGreaterThanOrEqual(2);
  expect(envelope.gain.ramps.at(-1)!.time).toBeGreaterThan(treeLandTime + 0.4);
});
it("bounds simultaneous battlefield voices but reserves room for local fire and nearby blasts", () => {
  const { a } = setup();
  for (let i = 0; i < 100; i++) a.play(cue);
  expect(a.stats.played).toBe(28);
  expect(a.stats.dropped).toBe(72);
  for (let i = 0; i < 20; i++) a.play({ ...cue, kind: "artillery" });
  expect(a.stats.peakVoices).toBe(40);
  expect(a.stats.byKind.artillery).toBe(20);
  expect(a.stats.stolen).toBe(8);
  a.pause();
  a.resume();
  a.play({ ...cue, local: true });
  expect(a.stats.played).toBe(49);
});
it("disconnects all voices on pause and restart, cancels delayed sounds, and ignores paused play requests", () => {
  const { a, c } = setup();
  a.play(cue);
  a.play({ ...cue, kind: "grenade", distance: 85 });
  a.tone(500);
  const voices = c.nodes.slice(persistent);
  a.pause();
  expect(c.state).toBe("suspended");
  expect(voices.every((n) => n.disconnected)).toBe(true);
  a.play(cue);
  expect(a.stats.played).toBe(2);
  a.resume();
  a.play(cue);
  a.reset();
  expect(a.stats.played).toBe(0);
  expect(a.stats.peakVoices).toBe(0);
  a.play(cue);
  expect(a.stats.peakVoices).toBe(1);
});
it("rotates the listener with aim, recovers muffled hearing and clamps volume including mute", () => {
  const { a, c } = setup();
  a.listener({ x: 4, y: 2, z: 8 }, Math.PI / 2, 0);
  expect(c.listener.forwardX.value).toBeCloseTo(1);
  expect(c.listener.forwardZ.value).toBeCloseTo(0);
  expect(c.listener.upY.value).toBe(1);
  expect(c.listener.positionX.value).toBe(4);
  a.muffle(1);
  expect(c.nodes[0].frequency.value).toBeLessThan(1200);
  a.muffle(0);
  expect(c.nodes[0].frequency.value).toBe(18000);
  a.volume(-1);
  expect(c.nodes[2].gain.value).toBe(0);
  a.volume(5);
  expect(c.nodes[2].gain.value).toBe(1);
});
it("places a Firefox listener, which has no AudioParams, with setPosition and setOrientation", () => {
  // Firefox froze every battle at the countdown (2026-12-19): listener.positionX is undefined there.
  const { a, c } = setup();
  const calls: number[][] = [];
  (c as unknown as { listener: object }).listener = {
    setPosition: (...v: number[]) => calls.push(v),
    setOrientation: (...v: number[]) => calls.push(v),
  };
  expect(() => a.listener({ x: 4, y: 2, z: 8 }, Math.PI / 2, 0)).not.toThrow();
  expect(calls[0]).toEqual([4, 2, 8]);
  expect(calls[1][0]).toBeCloseTo(1);
  expect(calls[1][2]).toBeCloseTo(0);
  expect(calls[1][4]).toBe(1);
});
it("shares the limited game mix with capture and cleans up completed voice nodes", () => {
  const { a, c } = setup();
  expect(c.nodes[3].targets).toContain(c.destination);
  expect(c.nodes[3].targets).toContain(a.capture);
  a.play({ ...cue, occluded: true });
  expect(a.stats.occluded).toBe(1);
  expect(a.stats.spatial).toBe(1);
  const nodes = c.nodes.slice(persistent);
  const source = nodes.find((n) => n.onended)!;
  expect(source).toBeDefined();
  source.onended!();
  expect(nodes.every((n) => n.disconnected)).toBe(true);
  a.pause(); // already ended voices must also tolerate lifecycle cleanup.
});

it("uses unpitched explosion layers and guarantees a blast voice when rifle chatter saturates the mix", () => {
  const { a, c } = setup();
  a.play({ ...cue, kind: "artillery" });
  expect(c.oscillators).toBe(0);
  a.reset();
  for (let i = 0; i < 40; i++) a.play({ ...cue, local: true });
  expect(a.stats.peakVoices).toBe(40);
  a.play({ ...cue, kind: "grenade" });
  expect(a.stats.byKind.grenade).toBe(1);
  expect(a.stats.stolen).toBe(1);
  expect(a.stats.peakVoices).toBe(40);
});

it("drops an unavailable co-op call without disrupting effects or replaying it after loading", async () => {
  let release: ((v: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void)[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise((resolve) => release.push(resolve))),
  );
  const { a } = setup(),
    pending = a.prepareCoopVoices();
  a.play({ ...cue, kind: "voice", line: "on-me" });
  expect(a.stats.voiceMissing).toBe(1);
  a.play(cue);
  expect(a.stats.byKind.rifle).toBe(1);
  a.pause();
  for (const done of release) done({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  await pending;
  expect(a.stats.byKind.voice ?? 0).toBe(0);
  a.resume();
  a.play({ ...cue, kind: "voice", line: "on-me" });
  expect(a.stats.byKind.voice).toBe(1);
});
it("ships the wordless co-op calls as short, non-silent mono PCM clips", () => {
  for (const line of ["hold-line", "on-me"])
    for (const seat of [0, 1]) {
      const bytes = readFileSync(new URL(`../public/audio/voices/${line}-${seat}.wav`, import.meta.url));
      expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
      expect(bytes.toString("ascii", 8, 12)).toBe("WAVE");
      const fmt = bytes.indexOf("fmt "),
        data = bytes.indexOf("data");
      expect(bytes.readUInt16LE(fmt + 8)).toBe(1);
      expect(bytes.readUInt16LE(fmt + 10)).toBe(1);
      expect(bytes.readUInt32LE(fmt + 12)).toBe(22050);
      expect(bytes.readUInt16LE(fmt + 22)).toBe(16);
      const n = bytes.readUInt32LE(data + 4);
      // A call stays under a second so it fits the gesture.
      expect(n / 2 / 22050).toBeGreaterThan(0.2);
      expect(n / 2 / 22050).toBeLessThan(1);
      let energy = 0;
      for (let i = data + 8; i < data + 8 + n; i += 2) energy += bytes.readInt16LE(i) ** 2;
      expect(Math.sqrt(energy / (n / 2))).toBeGreaterThan(1000);
    }
});
it("loads the co-op voice takes and lets the other player answer during playback", async () => {
  const fetch = vi.fn(async (_url: string) => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(16),
  }));
  vi.stubGlobal("fetch", fetch);
  const { a, c } = setup();
  await Promise.all([a.prepareCoopVoices(), a.prepareCoopVoices()]);
  expect(fetch.mock.calls.map(([url]) => url.split("/").at(-1))).toEqual([
    "hold-line-0.wav",
    "hold-line-1.wav",
    "on-me-0.wav",
    "on-me-1.wav",
  ]);
  const spoken = { ...cue, kind: "voice" as const, line: "hold-line" as const };
  a.play({ ...spoken, seed: 0, local: true });
  a.play({ ...spoken, seed: 0, local: true });
  a.play({ ...spoken, line: "on-me", seed: 1, occluded: true });
  expect(a.stats.byKind.voice).toBe(2);
  expect(a.stats.spatial).toBe(1);
  expect(a.stats.occluded).toBe(1);
  expect(c.nodes.filter((node) => node.onended)).toHaveLength(2);
  a.pause();
  expect(c.nodes.filter((node) => node.onended)).toHaveLength(0);
});
it("gives mounted guns a deep report with belt clatter, and never drops the player's own burst", () => {
  const { a, c } = setup();
  const before = c.nodes.length;
  a.play({ ...cue, kind: "heavyGun", local: true, weaponId: "MG 08" });
  const local = c.nodes.length - before;
  expect(c.nodes.some((n) => n.frequency.starts.some((f) => Math.abs(f - 72 * 0.84) < 0.01))).toBe(true);
  const middle = c.nodes.length;
  a.play({ ...cue, kind: "heavyGun", weaponId: "Vickers" });
  // The operator alone hears the feed: three more nodes for the clatter layer.
  expect(local).toBeGreaterThan(c.nodes.length - middle - 1);
  a.reset();
  // A full mix: distant rifles and the cracks of rounds passing close.
  for (let i = 0; i < 28; i++) a.play({ ...cue, kind: "rifle" });
  for (let i = 0; i < 12; i++) a.play({ ...cue, kind: "crack" });
  a.play({ ...cue, kind: "heavyGun", local: true, weaponId: "Vickers" });
  expect(a.stats.byKind.heavyGun).toBe(1);
  expect(a.stats.stolen).toBe(1);
});
it("delays a spent case's ring to land after its shot", () => {
  const { a, c } = setup();
  a.play({ ...cue, kind: "brass", local: true, delay: 0.4 });
  expect(a.stats.byKind.brass).toBe(1);
  expect(c.nodes.some((n) => n.gain.ramps.some((r) => r.time > 0.4 && r.time < 0.5))).toBe(true);
});

// The sound bank renders on idle slices here (no worker in node), once.
async function banked() {
  const { a, c } = setup();
  await a.prepare("open", ["SMLE Mk III", "Webley Mk VI"], [1]);
  return { a, c };
}
it("plays shots from the sound bank once it is built: one buffer, its place, its echo and the speed of sound", async () => {
  const { a, c } = await banked();
  expect(a.bankStats!.workerless).toBe(true);
  expect(a.bankStats!.takes).toBeGreaterThan(100);
  const first = c.nodes.length;
  a.play({ ...cue, kind: "serviceRifle", weaponId: "SMLE Mk III", distance: 171.5, at: { x: 0, y: 2, z: -171.5 } });
  const made = c.nodes.slice(first);
  const source = made.find((n) => n.buffer)!;
  expect(source).toBeDefined();
  expect(c.oscillators).toBe(0);
  // Heard half a second after it was fired, from 170 m.
  expect(source.startedAt[0]).toBeCloseTo(0.5, 2);
  const pan = made.find((n) => n.positionZ.value === -171.5)!;
  expect(pan).toBeDefined();
  expect(made.length).toBeLessThanOrEqual(5);
  expect(a.stats.sampled).toBe(1);
  // The player's own rifle is heard at once, in the head, with no panner.
  const own = c.nodes.length;
  a.play({ ...cue, kind: "serviceRifle", weaponId: "SMLE Mk III", local: true, distance: 0 });
  expect(c.nodes.slice(own).find((n) => n.buffer)!.startedAt[0]).toBe(0);
  expect(c.nodes.slice(own).some((n) => n.positionX.value === 10)).toBe(false);
  // A cue already timed to arrive is not delayed again.
  const timed = c.nodes.length;
  a.play({ ...cue, kind: "fieldGun", distance: 200, arrived: true });
  expect(c.nodes.slice(timed).find((n) => n.buffer)!.startedAt[0]).toBe(0);
}, 60000);

it("keeps a distant battle within its own budget by cutting the oldest roll short, never the near fire", async () => {
  const { a } = await banked();
  for (let i = 0; i < 30; i++) a.play({ ...cue, kind: "rifle", distance: 300, seed: i });
  expect(a.stats.tierStolen).toBe(30 - 8);
  expect(a.stats.dropped).toBe(0);
  for (let i = 0; i < 5; i++) a.play({ ...cue, kind: "rifle", distance: 8, seed: i });
  expect(a.stats.tierStolen).toBe(22);
  a.play({ ...cue, kind: "impact", surface: "metal", distance: 6 });
  a.play({ ...cue, kind: "ricochet", distance: 6 });
  a.play({ ...cue, kind: "crack", subsonic: true, distance: 1 });
  a.play({ ...cue, kind: "mortarLaunch", heavy: true, distance: 30 });
  a.play({ ...cue, kind: "artillery", blast: "heavy", distance: 260 });
  expect(Object.keys(a.stats.byKind)).toEqual(expect.arrayContaining(["impact", "ricochet", "crack", "mortarLaunch", "artillery"]));
}, 60000);

it("keeps one roaring voice per flamethrower while its jet burns and lets it die away after", async () => {
  const { a, c } = await banked();
  const first = c.nodes.length;
  for (let i = 0; i < 5; i++) a.play({ ...cue, kind: "flame", actor: 3, seed: i });
  const loops = c.nodes.slice(first).filter((n) => n.buffer && (n as unknown as { loop?: boolean }).loop);
  expect(loops).toHaveLength(1);
  c.currentTime = 1;
  a.listener({ x: 0, y: 0, z: 0 }, 0, 0);
  a.play({ ...cue, kind: "flame", actor: 3, seed: 9 });
  expect(c.nodes.slice(first).filter((n) => n.buffer && (n as unknown as { loop?: boolean }).loop)).toHaveLength(2);
}, 60000);

it("rings the ears after a close blast, in the head rather than the muffled world", () => {
  const { a, c } = setup();
  a.muffle(0.02);
  expect(c.oscillators).toBe(0);
  a.muffle(0.9);
  expect(c.oscillators).toBe(3);
  a.muffle(0.4);
  expect(c.oscillators).toBe(3);
});

it("borrows the old synthesis for the new cues until the bank has them", () => {
  const { a } = setup();
  a.play({ ...cue, kind: "impact", surface: "wood" });
  a.play({ ...cue, kind: "tankGun" });
  a.play({ ...cue, kind: "mortarLaunch" });
  expect(a.stats.byKind.impact).toBeUndefined();
  expect(a.stats.byKind.artillery).toBe(1);
  expect(a.stats.byKind.grenade).toBe(1);
});

it("places the nearest enemy shots through HRTF, a few at once, and clears their echo", async () => {
  const { a, c } = await banked();
  const models = (cueOf: Partial<SoundCue>) => {
    const first = c.nodes.length;
    a.play({ ...cue, kind: "rifle", distance: 30, ...cueOf });
    return c.nodes.slice(first).map((n) => (n as unknown as { panningModel?: string }).panningModel);
  };
  expect(models({})).not.toContain("HRTF");
  expect(models({ hostile: true, distance: 200 })).not.toContain("HRTF");
  for (let i = 0; i < sampledRules.placed; i++) expect(models({ hostile: true, seed: i })).toContain("HRTF");
  expect(models({ hostile: true })).not.toContain("HRTF");
  // Once the shots have died away, there is room again.
  a.reset();
  expect(models({ hostile: true })).toContain("HRTF");
  expect(shotEcho(20)).toBeCloseTo(sampledRules.clearShare);
  expect(shotEcho(300)).toBe(1);
}, 60000);

it("takes a refusal to start the sound quietly, and asks again at the next touch", async () => {
  const { a, c } = setup();
  c.state = "suspended";
  const refused = vi.spyOn(c, "resume").mockRejectedValueOnce(new DOMException("Failed to start the audio device", "InvalidStateError"));
  a.wake();
  // An unhandled rejection would fail this run.
  await new Promise((done) => setTimeout(done));
  expect(a.heldBack).toBe(true);
  a.wake();
  expect(refused).toHaveBeenCalledTimes(2);
  expect(a.heldBack).toBe(false);
});
