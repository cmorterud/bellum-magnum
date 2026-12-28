// Turns the takes people recorded into the game's voices: each is cleaned,
// trimmed to the sound itself, set to its level and packed with that person's
// others into one small file in public/audio/voices, listed in src/voice-takes.ts.
//
//   node tools/cut-voice-takes.mjs takes.json [--drop id,id] [--listen dir]
//
// takes.json is a list of { sound, who, mime, audio (base64) }, or the
// recording page's own export ({ docs: [{ id, data }] }). --listen also writes
// every finished take as a WAV. Needs ffmpeg. Only recordings of real people
// who agreed to it go in: never a computer-generated voice.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { wav } from "./audio-clips/wav.mjs";

export const rate = 44100;
// The loudest fifth of a second of each sound (RMS, of full scale), and the longest it may run (s).
export const sounds = {
  hit: { level: 0.2, most: 1.2 },
  flinch: { level: 0.16, most: 1.2 },
  groan: { level: 0.16, most: 4 },
  cry: { level: 0.22, most: 3 },
  breath: { level: 0.12, most: 5 },
  shout: { level: 0.22, most: 1.5 },
  heave: { level: 0.18, most: 2 },
  last: { level: 0.14, most: 3.5 },
  charge: { level: 0.22, most: 5 },
  cheer: { level: 0.22, most: 5 },
};
const gap = 0.12;

/** The sound itself out of a take: its quiet ends cut off, faded, and set to `level`. Null when there is nothing in it. */
export function trim(samples, { level, most }) {
  const step = Math.round(rate / 100),
    raw = [];
  for (let i = 0; i + step <= samples.length; i += step) {
    let sum = 0;
    for (let j = i; j < i + step; j++) sum += samples[j] ** 2;
    raw.push(Math.sqrt(sum / step));
  }
  // The middle one of every five: a single click (a tap on the screen to start or stop) is not the sound.
  const frames = raw.map((_, i) => raw.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b)[2] ?? 0);
  const top = frames.reduce((a, b) => Math.max(a, b), 0);
  if (top < 0.004) return null;
  // Louder than the room, and within 30 dB of the sound's own loudest.
  const room = [...frames].sort((a, b) => a - b)[Math.floor(frames.length * 0.1)],
    floor = Math.min(top * 0.25, Math.max(top * 0.032, room * 2.2)),
    runs = [];
  frames.forEach((f, i) => {
    if (f <= floor) return;
    const run = runs.at(-1);
    if (run && i - run.to <= 15) run.to = i;
    else runs.push({ from: i, to: i });
  });
  const kept = runs.filter((r) => r.to - r.from >= 4);
  if (!kept.length) return null;
  const from = Math.max(0, kept[0].from * step - Math.round(0.012 * rate)),
    to = Math.min(samples.length, (kept.at(-1).to + 1) * step + Math.round(0.07 * rate), from + Math.round(most * rate)),
    out = Float32Array.from(samples.subarray(from, to));
  const heard = frames.slice(kept[0].from, kept.at(-1).to + 1),
    window = Math.min(20, heard.length);
  let loudest = 0;
  for (let i = 0; i + window <= heard.length; i++)
    loudest = Math.max(loudest, Math.sqrt(heard.slice(i, i + window).reduce((a, f) => a + f * f, 0) / window));
  const gain = level / loudest,
    into = Math.round(0.006 * rate),
    away = Math.round(Math.min(0.06 * rate, out.length / 4));
  for (let i = 0; i < out.length; i++) {
    // Peaks bend over instead of clipping.
    const x = out[i] * gain,
      size = Math.abs(x);
    out[i] = size <= 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((size - 0.7) / 0.25));
    out[i] *= Math.min(1, i / into, (out.length - 1 - i) / away);
  }
  return out;
}
/** Lay one person's takes end to end, with a silence between: the samples, and where each begins. */
export function pack(takes) {
  const quiet = Math.round(gap * rate),
    all = new Float32Array(takes.reduce((n, t) => n + t.samples.length + quiet, quiet)),
    at = [];
  let n = quiet;
  for (const t of takes) {
    all.set(t.samples, n);
    at.push({ sound: t.sound, from: +(n / rate).toFixed(3), seconds: +(t.samples.length / rate).toFixed(3) });
    n += t.samples.length + quiet;
  }
  return { all, at };
}
export function listing(source, rows) {
  const lines = rows.map((r) => `  { sound: "${r.sound}", file: "${r.file}", from: ${r.from}, seconds: ${r.seconds} },`);
  const start = source.indexOf("export const voiceTakes");
  return `${source.slice(0, start)}export const voiceTakes: VoiceTake[] = [${lines.length ? `\n${lines.join("\n")}\n` : ""}];\n`;
}
const stereo = (samples) =>
  Buffer.from(Int16Array.from({ length: samples.length * 2 }, (_, i) => samples[i >> 1] * 32767).buffer).toString("base64");
function decode(bytes) {
  // From a file, since a phone's recording may keep its index at the end.
  const held = join(mkdtempSync(join(tmpdir(), "take-")), "take");
  writeFileSync(held, bytes);
  // Below a man's voice there is only handling and wind; a light touch on the hiss.
  const run = spawnSync(
    "ffmpeg",
    ["-v", "error", "-i", held, "-af", "highpass=f=85,afftdn=nr=8:nf=-45", "-ac", "1", "-ar", `${rate}`, "-f", "f32le", "pipe:1"],
    { maxBuffer: 1 << 28 },
  );
  rmSync(dirname(held), { recursive: true });
  if (run.status !== 0) throw Error(run.stderr.toString().trim() || "ffmpeg could not read it");
  return new Float32Array(Uint8Array.from(run.stdout).buffer);
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args.splice(i, 2)[1] : undefined;
  };
  const drop = new Set((flag("--drop") ?? "").split(",").filter(Boolean)),
    listen = flag("--listen"),
    folder = "public/audio/voices",
    list = "src/voice-takes.ts";
  if (!args[0]) throw Error("Name the file of takes.");
  const file = JSON.parse(readFileSync(args[0], "utf8"));
  const docs = (Array.isArray(file) ? file : file.docs).map((d, i) => ({ id: d.id ?? `${i}`, ...(d.data ?? d) }));
  if (listen) mkdirSync(listen, { recursive: true });
  const people = new Map();
  for (const doc of docs) {
    const rules = sounds[doc.sound];
    if (!rules || drop.has(doc.id)) continue;
    let samples = null,
      why = "nothing loud enough in it";
    try {
      samples = trim(decode(Buffer.from(doc.audio, "base64")), rules);
    } catch (e) {
      why = e.message;
    }
    if (!samples) {
      console.log(`left out ${doc.id} (${doc.sound}, person ${doc.who}): ${why}`);
      continue;
    }
    if (listen) writeFileSync(join(listen, `${doc.sound}-${doc.who}-${doc.id}.wav`), wav({ rate, pcm: stereo(samples) }));
    people.set(doc.who, [...(people.get(doc.who) ?? []), { sound: doc.sound, samples }]);
  }
  for (const old of readdirSync(folder)) if (/^man-\d+\.mp3$/.test(old)) rmSync(join(folder, old));
  const rows = [];
  for (const [who, takes] of [...people].sort((a, b) => a[0] - b[0])) {
    const { all, at } = pack(takes),
      name = `man-${Number(who)}.mp3`,
      out = join(folder, name);
    execFileSync(
      "ffmpeg",
      ["-v", "error", "-y", "-f", "f32le", "-ar", `${rate}`, "-ac", "1", "-i", "pipe:0", "-map_metadata", "-1", "-b:a", "80k", out],
      { input: Buffer.from(all.buffer) },
    );
    rows.push(...at.map((t) => ({ ...t, file: name })));
    console.log(`${name}: ${takes.length} takes, ${(all.length / rate).toFixed(1)} s, ${(statSync(out).size / 1024).toFixed(0)} KB`);
  }
  writeFileSync(list, listing(readFileSync(list, "utf8"), rows));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
