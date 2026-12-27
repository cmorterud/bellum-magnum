import assert from "node:assert/strict";
import { test } from "node:test";
import { listing, pack, rate, sounds, trim } from "./cut-voice-takes.mjs";

const noise = (i) => ((Math.imul(i + 1, 2654435761) >>> 0) / 2 ** 31 - 1) * 1;
// A quiet room, a tap on the screen, then the sound for `seconds` from `at`.
function take(at, seconds, loud, length = 3) {
  return Float32Array.from({ length: length * rate }, (_, i) => {
    const t = i / rate;
    return noise(i) * (t >= at && t < at + seconds ? loud : t > 0.1 && t < 0.106 ? 0.5 : 0.002);
  });
}
const rms = (x) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);

test("cuts a take down to the sound, without the tap that started it", () => {
  const cut = trim(take(1.2, 0.5, 0.3), sounds.hit);
  assert.ok(cut.length / rate > 0.5);
  assert.ok(cut.length / rate < 0.62);
  assert.ok(Math.abs(cut[0]) < 0.005);
  assert.ok(Math.abs(cut.at(-1)) < 0.005);
});
test("sets a quiet take and a loud one to the same level, neither clipped", () => {
  const [quiet, loud] = [0.03, 0.9].map((v) => trim(take(0.5, 0.8, v), sounds.groan));
  assert.ok(Math.abs(rms(quiet) / rms(loud) - 1) < 0.05);
  for (const x of [quiet, loud]) assert.ok(x.reduce((a, v) => Math.max(a, Math.abs(v)), 0) < 0.96);
});
test("leaves out an empty take, and cuts one that runs on", () => {
  assert.equal(trim(take(0, 0, 0), sounds.hit), null);
  assert.ok(Math.abs(trim(take(0.2, 2.6, 0.3), sounds.hit).length / rate - sounds.hit.most) < 0.05);
});
test("packs a person's takes where the list says they are", () => {
  const { all, at } = pack([
    { sound: "hit", samples: new Float32Array(rate).fill(0.5) },
    { sound: "cry", samples: new Float32Array(rate / 2).fill(0.25) },
  ]);
  assert.deepEqual(
    at.map((t) => t.seconds),
    [1, 0.5],
  );
  assert.equal(all[Math.round((at[1].from + 0.1) * rate)], 0.25);
  assert.equal(all[Math.round((at[1].from - 0.05) * rate)], 0);
});
test("rewrites only the list", () => {
  const source = "export type A = 1;\nexport const voiceTakes: VoiceTake[] = [\n  { old: true },\n];\n";
  assert.equal(listing(source, []), "export type A = 1;\nexport const voiceTakes: VoiceTake[] = [];\n");
  assert.ok(
    listing(source, [{ sound: "hit", file: "man-1.mp3", from: 0.12, seconds: 0.5 }]).includes(
      '[\n  { sound: "hit", file: "man-1.mp3", from: 0.12, seconds: 0.5 },\n];',
    ),
  );
});
