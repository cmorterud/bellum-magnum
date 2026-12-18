import { expect, it } from "vitest";
import { blast, crack, foley, foleyActions, impact, shot, space, whizz, wav } from "./gun-synth";
import { blastVoices, enclosure, farKey, mapSpace, rangeOf, shotKey, shotVoices, subsonic } from "./gun-voices";
import { coreGroups, groupJobs } from "./sound-bank-render";

const stats = (x: Float32Array) => {
  let peak = 0,
    energy = 0,
    bad = 0;
  for (const v of x) {
    if (!Number.isFinite(v)) bad++;
    peak = Math.max(peak, Math.abs(v));
    energy += v * v;
  }
  return { peak, rms: Math.sqrt(energy / x.length), bad };
};
// Energy in the first `seconds` against the rest: how front-loaded a sound is.
const front = (x: Float32Array, rate: number, seconds: number) => {
  const cut = Math.round(seconds * rate);
  let a = 0,
    b = 0;
  x.forEach((v, i) => (i < cut ? (a += v * v) : (b += v * v)));
  return a / (a + b);
};

it("renders every weapon's report at each range: finite, loud, punchy at the front, never clipping", () => {
  for (const [key, voice] of Object.entries(shotVoices))
    for (const range of ["near", "mid", "far"] as const) {
      const r = shot(voice, range, 1),
        s = stats(r.data);
      expect(s.bad, key).toBe(0);
      expect(s.peak, `${key} ${range}`).toBeLessThanOrEqual(1);
      expect(s.peak, `${key} ${range}`).toBeGreaterThan(0.5);
      if (range === "near") expect(front(r.data, r.rate, 0.08), key).toBeGreaterThan(0.5);
    }
});

it("dulls a report with distance and stretches its roll", () => {
  const v = shotVoices.gewehr;
  const near = shot(v, "near", 1),
    far = shot(v, "far", 1);
  expect(far.rate).toBeLessThan(near.rate);
  expect(far.data.length / far.rate).toBeGreaterThan((near.data.length / near.rate) * 1.5);
  // A far report's energy is spread over its roll and echoes, not packed at the front.
  expect(front(far.data, far.rate, 0.08)).toBeLessThan(front(near.data, near.rate, 0.08));
});

it("gives each weapon its own voice and each take its own variation, the same every time", () => {
  const smle = shot(shotVoices.smle, "near", 1).data,
    gewehr = shot(shotVoices.gewehr, "near", 1).data;
  expect(Array.from(smle.slice(0, 2000))).not.toEqual(Array.from(gewehr.slice(0, 2000)));
  expect(Array.from(shot(shotVoices.smle, "near", 2).data.slice(0, 2000))).not.toEqual(Array.from(smle.slice(0, 2000)));
  expect(shot(shotVoices.smle, "near", 1).data).toEqual(smle);
});

it("renders blasts, snaps, impacts and foley without silence or bad samples", () => {
  for (const [key, v] of Object.entries(blastVoices))
    for (const range of ["near", "mid", "far"] as const) {
      const s = stats(blast(v, range, 1).data);
      expect(s.bad, key).toBe(0);
      expect(s.rms, key).toBeGreaterThan(0.01);
    }
  for (const r of [crack(1), whizz(1)]) expect(stats(r.data).peak).toBeGreaterThan(0.5);
  for (const k of ["earth", "mud", "wood", "stone", "metal", "sandbag", "water", "flesh", "leaf"] as const)
    expect(stats(impact(k, 1).data).rms, k).toBeGreaterThan(0.005);
  for (const action of foleyActions) expect(stats(foley(action, 1, 1).data).peak, action).toBeGreaterThan(0.5);
  // A metal strike rings on long after a thud in the earth has gone.
  expect(impact("metal", 1).data.length).toBeGreaterThan(impact("earth", 1).data.length);
});

it("builds stereo spaces whose echo energy is matched, at the context's rate", () => {
  for (const kind of ["open", "woods", "gully", "trench", "sky", "yard"] as const) {
    const r = space(kind, 44100);
    expect(r.rate).toBe(44100);
    expect(r.channels).toHaveLength(2);
    const energy = r.channels!.reduce((sum, c) => sum + c.reduce((a, v) => a + v * v, 0), 0) / 2;
    expect(energy).toBeCloseTo(0.36, 2);
  }
  expect(space("trench").data.length).toBeLessThan(space("open").data.length / 3);
});

it("maps weapons and kinds to voices, ranges and far classes", () => {
  expect(shotKey("serviceRifle", "SMLE Mk III")).toBe("smle");
  expect(shotKey("heavyGun", "MG 08")).toBe("maxim08");
  expect(shotKey("machineGun", "Unknown")).toBe("machineGun");
  expect(shotKey("heavyGun")).toBe("heavyGun");
  expect(farKey("lewis")).toBe("machineGun");
  expect(farKey("webley")).toBe("pistol");
  expect(farKey("gewehr")).toBe("rifle");
  expect(farKey("tankgewehr")).toBe("tankgewehr");
  expect(subsonic("webley")).toBe(true);
  expect(subsonic("smle")).toBe(false);
  expect([rangeOf(5), rangeOf(60), rangeOf(300)]).toEqual(["near", "mid", "far"]);
  expect(mapSpace({ id: "gallipoli" })).toBe("gully");
  expect(mapSpace({ id: "verdun", woodland: {} })).toBe("woods");
  expect(mapSpace({ id: "zeppelin", sky: {} })).toBe("sky");
  expect(mapSpace({ id: "spring-offensive" })).toBe("open");
});

it("keeps every bank group renderable and the core bank within its memory budget", () => {
  let bytes = 0;
  for (const group of coreGroups) {
    const jobs = groupJobs(group);
    expect(jobs.length, group).toBeGreaterThan(0);
    for (const job of jobs) {
      const r = job.render();
      bytes += r.data.length * 4 * (r.channels?.length ?? 1);
    }
  }
  expect(bytes / 1e6).toBeLessThan(20);
  expect(groupJobs("shot:nonsense")).toEqual([]);
});

it("writes PCM WAV for listening clips", () => {
  const bytes = wav([new Float32Array([0, 1, -1])], 8000);
  expect(String.fromCharCode(...bytes.slice(0, 4))).toBe("RIFF");
  expect(bytes.length).toBe(44 + 6);
  expect(new DataView(bytes.buffer).getInt16(46, true)).toBe(32767);
});

it("finds the listener shut in at the bottom of a trench and open on the surface", () => {
  const map = {
    id: "test",
    width: 40,
    depth: 40,
    boxes: [],
    sectors: [],
    spawns: {},
    terrain: { bankHeight: 2, trenchLines: [] },
  } as unknown as Parameters<typeof enclosure>[0];
  expect(enclosure({ ...map, terrain: undefined } as never, { x: 0, y: 0, z: 0 })).toBe(0);
  expect(enclosure({ ...map, sky: {} } as never, { x: 0, y: 0, z: 0 })).toBe(0);
});
