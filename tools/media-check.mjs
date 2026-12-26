// Looks over freshly filmed pictures and clips before they go near the site,
// and copies the good ones into place (the README media workflow):
//   node tools/media-check.mjs <filmed folder> [--readme]
// The filmed folder is laid out as the repository is (public/covers/...). A
// file is turned away if it can't be read, has the wrong size, shows next to
// nothing (a black or blank frame, a camera inside a wall), or is a clip that
// is cut short, stands still or is too big. The old file then stays. It stays
// too when nobody could tell the new one from it, so that a retake doesn't
// swell the repository for nothing. The README's GIFs count only with
// --readme. Prints
// {"passed":[names],"kept":[names],"refused":["file: why"]}; a picture or clip passes only
// with all of its files. Needs ffmpeg.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { previewShots } from "./map-preview-shots.mjs";
import { clipPieces } from "./media-stamps.mjs";

/** The files each name is made of, with the size and length they should have. */
export function expectedFiles(name, { readme = false } = {}) {
  const shot = previewShots[name],
    piece = clipPieces.find((p) => p.name === name);
  if (shot)
    return [
      { file: `public/previews/${name}.jpg`, size: shot.mission ? [960, 540] : [640, 360] },
      { file: `public/covers/${name}.webp`, size: [1920, 1080] },
    ];
  if (!piece) throw Error("Nothing is filmed as " + name);
  if ((piece.frames ?? 1) < 2) return [{ file: `docs/media/${piece.file}`, size: piece.size }];
  const size = piece.clipSize ?? piece.size;
  return [
    // The caps are src/landing-clips.test.ts's.
    { file: `public/clips/${name}.mp4`, size, frames: piece.frames, most: 900_000 },
    { file: `public/clips/${name}.jpg`, size, most: 120_000 },
    ...(piece.clipOnly || !readme ? [] : [{ file: `docs/media/${piece.file}`, size: piece.size, frames: piece.frames }]),
  ];
}

const small = [160, 90];
/** Every frame, small and grey, and the size it was filmed at. */
export function readFrames(path) {
  const pixels = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", path, "-vf", `scale=${small.join(":")},format=gray`, "-fps_mode", "passthrough", "-f", "rawvideo", "-"],
    { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] },
  );
  const size = execFileSync("ffprobe", [
    ...["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x"],
    path,
  ])
    .toString()
    .trim()
    .split("x")
    .map(Number);
  const area = small[0] * small[1];
  return { size, frames: Array.from({ length: pixels.length / area }, (_, i) => pixels.subarray(i * area, (i + 1) * area)) };
}

/** How far a frame's pixels stray from its average: 0 is one flat tone. */
export function contrast(frame) {
  const mean = frame.reduce((sum, v) => sum + v, 0) / frame.length;
  return Math.sqrt(frame.reduce((sum, v) => sum + (v - mean) ** 2, 0) / frame.length);
}
const difference = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;

/** What is wrong with a filmed file, or undefined. The darkest good one, Ypres in the rain, has a contrast of 8. */
export function faultOf({ size, frames }, expected, bytes) {
  if (size.join("x") !== expected.size.join("x")) return `is ${size.join("x")}, not ${expected.size.join("x")}`;
  if (expected.most && bytes >= expected.most) return `is ${bytes} bytes, over ${expected.most}`;
  if (frames.length < (expected.frames ?? 1)) return `has ${frames.length} of ${expected.frames ?? 1} frames`;
  const flat = frames.filter((frame) => contrast(frame) < 4).length;
  if (flat > frames.length / 4) return `shows next to nothing in ${flat} of ${frames.length} frames`;
  if (frames.length > 1 && !frames.some((frame) => difference(frame, frames[0]) > 0.3)) return "stands still";
}

/** The most that two films of the same length differ in any frame, or Infinity. */
export function change(before, after) {
  if (before.size.join() !== after.size.join() || before.frames.length !== after.frames.length) return Infinity;
  return Math.max(...after.frames.map((frame, i) => difference(frame, before.frames[i])));
}
/** Below this, a new picture or film looks the same as the old one (0 to 255). */
export const noticeable = 1;

/** Copies every whole, good set of files into the repository. */
export function placeMedia(filmed, repository, { readme = false } = {}) {
  const passed = [],
    kept = [],
    refused = [];
  for (const name of [...Object.keys(previewShots), ...clipPieces.map((p) => p.name)]) {
    const files = expectedFiles(name, { readme }),
      found = files.filter(({ file }) => existsSync(join(filmed, file)));
    if (!found.length) continue;
    let changed = 0;
    const faults = files.flatMap((expected) => {
      const path = join(filmed, expected.file);
      if (!existsSync(path)) return [`${expected.file}: was not filmed`];
      try {
        const film = readFrames(path),
          fault = faultOf(film, expected, statSync(path).size),
          old = join(repository, expected.file);
        changed = Math.max(changed, existsSync(old) ? change(readFrames(old), film) : Infinity);
        return fault ? [`${expected.file}: ${fault}`] : [];
      } catch (error) {
        return [
          `${expected.file}: can't be read (${
            String(error.stderr || error.message)
              .trim()
              .split("\n")[0]
          })`,
        ];
      }
    });
    if (faults.length) {
      refused.push(...faults);
      continue;
    }
    passed.push(name);
    console.error(`${name}: ${changed === Infinity ? "new" : "differs by " + changed.toFixed(2)}`);
    if (changed < noticeable) {
      kept.push(name);
      continue;
    }
    for (const { file } of files) {
      mkdirSync(dirname(join(repository, file)), { recursive: true });
      copyFileSync(join(filmed, file), join(repository, file));
    }
  }
  // The map guide draws its own plan when a picture or heatmap doesn't match the map, so those need no look.
  for (const folder of ["public/map-guide/overheads", "public/map-guide/heat"]) {
    if (!existsSync(join(filmed, folder))) continue;
    mkdirSync(join(repository, folder), { recursive: true });
    for (const file of readdirSync(join(filmed, folder)))
      if ([".jpg", ".json"].includes(extname(file))) copyFileSync(join(filmed, folder, basename(file)), join(repository, folder, file));
  }
  return { passed, kept, refused };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [filmed, ...flags] = process.argv.slice(2);
  if (!filmed) throw Error("Usage: media-check.mjs <filmed folder> [--readme]");
  const repository = fileURLToPath(new URL("..", import.meta.url));
  console.log(JSON.stringify(placeMedia(resolve(filmed), repository, { readme: flags.includes("--readme") })));
}
