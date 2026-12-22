// Makes one file of a recording's folder (record.mjs), leaving out what no
// recorded frame uses:
//   node native-test/record/pack.mjs <folder> <file>
// The file: a 4-byte length, a JSON header (`setup`: what exists before the
// first frame; `frames`: where each lies), the setup's contents, the frames.
import { closeSync, openSync, readdirSync, readFileSync, writeSync } from "node:fs";

const [folder, file] = process.argv.slice(2);
if (!file) throw Error("Usage: pack.mjs <folder> <file>");
const read = (name) => readFileSync(`${folder}/${name}`),
  names = readdirSync(folder),
  { meta, canvas } = JSON.parse(read("meta.json"));

// The setup's contents came in parts; find any stretch of them.
const parts = names
  .filter((f) => f.startsWith("snap-"))
  .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))
  .map(read);
const contents = (at, size) => {
  let i = 0;
  while (at >= parts[i].length) at -= parts[i++].length;
  return parts[i].subarray(at, at + size);
};

const things = new Map(meta.map((e) => [e.id, e])),
  used = new Set(),
  // Setup buffers and textures the frames write to: put back when the battle starts over.
  changed = new Set(),
  early = [];
const each = (value, found) => {
  if (!value || typeof value !== "object") return;
  if (value.$) found(value.$);
  else for (const key in value) each(value[key], found);
};
// Shaders and pipelines made in mid-battle are made beforehand, as a finished game would.
const beforehand = new Set(["sm", "bgl", "pl", "rp", "cp", "smp", "abgl", "qs"]);
// Bytes that follow each command of fixed size.
const sizes = {
  21: 4,
  23: 13,
  24: 13,
  25: 16,
  26: 20,
  27: 24,
  28: 16,
  29: 4,
  30: 16,
  31: 0,
  33: 8,
  34: 8,
  40: 0,
  41: 4,
  43: 12,
  44: 0,
  51: 20,
};

function readFrame(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    kept = [];
  let p = 0,
    keptTo = 0,
    draws = 0,
    triangles = 0;
  const u32 = (at) => view.getUint32(at, true),
    use = (id) => id && used.add(id),
    change = (id) => {
      use(id);
      changed.add(id);
    },
    json = () => {
      const size = u32(p);
      p += 4 + size;
      return JSON.parse(bytes.toString("utf8", p - size, p));
    };
  const command = () => {
    const op = bytes[p++];
    if (op === 20) {
      const pass = json();
      each(pass, use);
      for (const a of [...pass.colorAttachments, pass.depthStencilAttachment])
        for (const v of [a?.view, a?.resolveTarget]) if (v) changed.add(things.get(v.$).d.t);
    } else if (op === 50) {
      change(u32(p));
      p += 12 + u32(p + 8);
    } else if (op === 22 || op === 42) {
      use(u32(p + 1));
      p += 6 + 4 * bytes[p + 5];
    } else if (op >= 52 && op <= 55) each(json(), change);
    else {
      if (!(op in sizes)) throw Error(`Unknown command ${op}`);
      if ([21, 24, 33, 34, 41].includes(op)) use(u32(p));
      if (op === 23) use(u32(p + 1));
      // Copies to a buffer the page reads are its GPU timer's, and stay out.
      if (op === 51 && !(things.get(u32(p + 8))?.d.usage & 1)) [u32(p), u32(p + 8)].forEach(change);
      if (op === 25 || op === 26) {
        draws++;
        triangles += (u32(p) / 3) * u32(p + 4);
      }
      p += sizes[op];
    }
  };
  while (p < bytes.length) {
    const start = p,
      op = bytes[p++];
    if (op === 1) {
      const e = json();
      things.set(e.id, e);
      if (beforehand.has(e.k)) {
        early.push(e);
        kept.push(bytes.subarray(keptTo, start));
        keptTo = p;
      }
    } else if (op === 2) p += 4;
    else if (op === 3) {
      change(u32(p));
      p += 12 + u32(p + 8);
    } else if (op === 4) {
      const to = json();
      each(to.dst, change);
      p += to.n;
    } else if (op === 10) {
      p += 4;
      for (let n = u32(p - 4); n > 0; n--) {
        const end = p + 4 + u32(p);
        p += 4;
        while (p < end) command();
      }
    } else throw Error(`Unknown record ${op}`);
  }
  kept.push(bytes.subarray(keptTo));
  return { bytes: Buffer.concat(kept), draws, triangles: Math.round(triangles) };
}
const frames = names
  .filter((f) => f.startsWith("frame-"))
  .sort()
  .map((f) => readFrame(read(f)));

// And whatever those need: a bind group its textures, a pipeline its shaders.
const needed = new Set();
for (const queue = [...used]; queue.length; ) {
  const id = queue.pop(),
    e = things.get(id);
  if (!e || needed.has(id)) continue;
  needed.add(id);
  each(e.d, (other) => queue.push(other));
  for (const other of [e.d.t, e.d.pipeline]) if (other) queue.push(other);
}

const blob = [];
let blobSize = 0;
const keep = (at, size) => {
  blob.push(contents(at, size));
  blobSize += size;
  return blobSize - size;
};
const setup = [...meta, ...early]
  .filter((e) => needed.has(e.id) && !e.staging)
  .sort((a, b) => a.id - b.id)
  .map((e) => ({
    id: e.id,
    k: e.k,
    d: e.d,
    ...(e.canvas && { canvas: true }),
    ...(e.n && { n: e.n, at: keep(e.at, e.n) }),
    ...(e.sub && { sub: e.sub.map((s) => ({ ...s, at: keep(s.at, s.n) })) }),
    ...(changed.has(e.id) && { dirty: 1 }),
  }));
let end = 0;
const header = Buffer.from(
  JSON.stringify({
    version: 1,
    canvas,
    maxId: Math.max(...things.keys()) + 1,
    blobSize,
    setup,
    frames: frames.map((f) => [(end += f.bytes.length) - f.bytes.length, f.bytes.length]),
    draws: frames.map((f) => f.draws),
    triangles: frames.map((f) => f.triangles),
  }),
);
const length = Buffer.alloc(4);
length.writeUInt32LE(header.length);
const to = openSync(file, "w");
for (const part of [length, header, ...blob, ...frames.map((f) => f.bytes)])
  for (let at = 0; at < part.length; ) at += writeSync(to, part, at);
closeSync(to);
const mean = (key) => Math.round(frames.reduce((sum, f) => sum + f[key], 0) / frames.length);
console.log(
  `${frames.length} frames, ${mean("draws")} draws and ${mean("triangles")} triangles each on average, ${setup.length} things before them`,
);
