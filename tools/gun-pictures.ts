// Draws every gun made in Blender side-on, for the class menu (src/kit-render.ts):
// `npm run gun-pictures`, after a gun's shape has changed. It writes
// public/guns/<gun>.webp, and src/gun-pictures.json with a stamp of the models
// each was drawn from, which a test compares (src/kit-render.test.ts).
// No graphics card: every triangle is drawn into a depth buffer by hand, so
// that any machine gives the same picture.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { type GlbPart, readGlb } from "../src/glb-read";
import { picturedGuns, pictureFile, pictureFiles, pictureShapes, type PictureShape } from "../src/gun-pictures";
import { metals } from "../src/render/blender-join";

type V = [number, number, number];
/** What a gun shows at rest: not the clip, the loose rounds and the loader, which a hand brings. */
const atRest = new Set(["body", "bolt", "magazine", "cover", "link", "block"]);
/** How many dots a side make one of the picture's. */
const fine = 3;
const wood: V = [0.17, 0.075, 0.032];
const unit = (v: V): V => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The gun's own frame (x right, y up, -z to the muzzle) as the picture has it: muzzle to the right, seen from its left... and a little from above. */
const turned = ([x, y, z]: V): V => {
  const across = -z * 0.985 + x * 0.17,
    near = -x * 0.985 - z * 0.17;
  return [across, y * 0.985 - near * 0.17, near * 0.985 + y * 0.17];
};
const key = unit([-0.25, 0.8, 0.55]),
  rim = unit([0.5, 0.75, -0.2]),
  eye: V = [0, 0, 1];
const between = (a: V, b: V) => unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
const keyShine = between(key, eye);

function draw(parts: GlbPart[], { width, height, across }: PictureShape) {
  const w = width * fine,
    h = height * fine,
    color = new Float32Array(w * h * 3),
    depth = new Float32Array(w * h).fill(-Infinity);
  const shown = parts.filter((p) => atRest.has(p.group));
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  const placed = shown.map((p) => {
    const at: V[] = [];
    for (let i = 0; i < p.positions.length; i += 3) {
      const v = turned([p.positions[i], p.positions[i + 1], p.positions[i + 2]]);
      at.push(v);
      box[0] = Math.min(box[0], v[0]);
      box[1] = Math.min(box[1], v[1]);
      box[2] = Math.max(box[2], v[0]);
      box[3] = Math.max(box[3], v[1]);
    }
    return at;
  });
  // One scale for every gun, so that a pistol looks small; only what would not fit is drawn smaller.
  const scale = Math.min(w / across, (w * 0.95) / (box[2] - box[0]), (h * 0.9) / (box[3] - box[1]));
  const ox = w / 2 - ((box[0] + box[2]) / 2) * scale,
    oy = h / 2 + ((box[1] + box[3]) / 2) * scale;
  shown.forEach((p, n) => {
    const at = placed[n],
      walnut = p.material === "walnut",
      metal = (metals[p.material] ?? metals.steel).map((v) => v * 0.028) as V;
    for (let i = 0; i < p.indices.length; i += 3) {
      const ids = [p.indices[i], p.indices[i + 1], p.indices[i + 2]],
        [a, b, c] = ids.map((k): V => [ox + at[k][0] * scale, oy - at[k][1] * scale, at[k][2]]);
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (!area) continue;
      const left = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))),
        right = Math.min(w - 1, Math.floor(Math.max(a[0], b[0], c[0]))),
        top = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))),
        foot = Math.min(h - 1, Math.floor(Math.max(a[1], b[1], c[1])));
      for (let y = top; y <= foot; y++)
        for (let x = left; x <= right; x++) {
          const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area,
            v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area,
            s = 1 - u - v;
          if (u < 0 || v < 0 || s < 0) continue;
          const z = s * a[2] + u * b[2] + v * c[2],
            o = y * w + x;
          if (z <= depth[o]) continue;
          depth[o] = z;
          const mix = (row: Float32Array, wide: number, k: number) =>
            s * row[ids[0] * wide + k] + u * row[ids[1] * wide + k] + v * row[ids[2] * wide + k];
          let normal = unit(turned([mix(p.normals, 3, 0), mix(p.normals, 3, 1), mix(p.normals, 3, 2)]));
          if (normal[2] < 0) normal = [-normal[0], -normal[1], -normal[2]];
          const light = 0.34 + 0.16 * normal[1] + 1.15 * Math.max(0, dot(normal, key)) + 0.35 * Math.max(0, dot(normal, rim)),
            shine = Math.max(0, dot(normal, keyShine)) ** (walnut ? 22 : 34) * (walnut ? 0.05 : 0.2),
            // Steel mirrors the sky above and the ground below.
            sky = walnut ? 0 : 0.035 * Math.max(0, normal[1]) ** 1.5 + 0.012;
          for (let k = 0; k < 3; k++)
            color[o * 3 + k] =
              (walnut ? wood[k] : metal[k]) * mix(p.colors, 4, k) * 1.45 * light * 1.5 + shine + sky * (k === 2 ? 1.15 : 1);
        }
    }
  });
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      let filled = 0;
      for (let j = 0; j < fine; j++)
        for (let i = 0; i < fine; i++) {
          const o = (y * fine + j) * w + x * fine + i;
          if (depth[o] === -Infinity) continue;
          filled++;
          for (let k = 0; k < 3; k++) sum[k] += color[o * 3 + k];
        }
      if (!filled) continue;
      for (let k = 0; k < 3; k++) out[(y * width + x) * 4 + k] = 255 * Math.min(1, sum[k] / filled) ** (1 / 2.2);
      out[(y * width + x) * 4 + 3] = (255 * filled) / fine ** 2;
    }
  return out;
}

const only = process.argv.slice(2),
  stampsFile = "src/gun-pictures.json",
  stamps: Record<string, string> = {};
mkdirSync("public/guns", { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] }),
  page = await browser.newPage();
for (const weapon of picturedGuns) {
  const files = pictureFiles(weapon).map((name) => readFileSync(`public/models/${name}.glb`));
  stamps[pictureFile(weapon)] = createHash("sha256").update(Buffer.concat(files)).digest("hex").slice(0, 12);
  if (only.length && !only.includes(pictureFile(weapon))) continue;
  const parts = (await Promise.all(files.map((f) => readGlb(new Uint8Array(f).buffer as ArrayBuffer)))).flat();
  for (const shape of pictureShapes(weapon)) {
    const pixels = Buffer.from(draw(parts, shape)).toString("base64");
    const url = await page.evaluate(
      ({ pixels, width, height }) => {
        const canvas = Object.assign(document.createElement("canvas"), { width, height });
        canvas.getContext("2d")!.putImageData(
          new ImageData(
            Uint8ClampedArray.from(atob(pixels), (c) => c.charCodeAt(0)),
            width,
            height,
          ),
          0,
          0,
        );
        return canvas.toDataURL("image/webp", 0.86);
      },
      { pixels, width: shape.width, height: shape.height },
    );
    const file = Buffer.from(url.split(",")[1], "base64");
    writeFileSync(`public/guns/${pictureFile(weapon)}${shape.ending}.webp`, file);
    console.log(`${pictureFile(weapon)}${shape.ending}: ${(file.length / 1024).toFixed(1)} KB`);
  }
}
await browser.close();
writeFileSync(stampsFile, `${JSON.stringify(stamps, null, 2)}\n`);
