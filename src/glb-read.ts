// Reads a model packed by art/pack.py, which says how the numbers lie. Free of
// the engine, so tools and the kit screen can read the same file. The browser
// unzips it off the page; the rest is 2 to 10 ms a model, done in slices.
import { runSliced, type Work } from "./engine/sliced-work";

export interface GlbPart {
  /** What it belongs to: "body", "bolt", "magazine". */
  group: string;
  /** The game's own surface it is drawn with: "steel", "walnut". */
  material: string;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  /** Linear, four a vertex. */
  colors: Float32Array;
  indices: Uint16Array;
  /** What else each vertex carries, in bytes, by its name in the file: JOINTS_0, WEIGHTS_0 (255 is one)... */
  others: Record<string, Uint8Array>;
  /** What the script wrote beside the shape. */
  extras?: Record<string, unknown>;
}
interface Packed {
  group: string;
  material: string;
  corners: number;
  places: number;
  indices: number;
  from: number[];
  unit: number;
  slope: number;
  fine: number;
  tones: number;
  sheets: number[][];
  grey?: boolean;
  clear?: boolean;
  more?: Record<string, number>;
  extras?: Record<string, unknown>;
}

async function unzip(file: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new DataView(file);
  if (file.byteLength < 28 || head.getUint32(0, true) !== 0x46546c67) throw Error("Not a glTF model");
  const text = new Uint8Array(file, 20, head.getUint32(12, true)),
    { extensions } = JSON.parse(new TextDecoder().decode(text)) as { extensions?: { BM_packed?: { bytes: number } } };
  if (!extensions?.BM_packed) throw Error("Not packed by art/pack.py");
  const zipped = new Uint8Array(file, 28 + text.length, extensions.BM_packed.bytes);
  return new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/** Fails where the browser can't unzip (Safari before 16.4): the shape made in code stays. */
export async function readGlb(file: ArrayBuffer): Promise<GlbPart[]> {
  return runSliced(unpack(await unzip(file)), { budgetMs: 3 });
}

/** Stops after every few rows. */
function* unpack(open: ArrayBuffer): Work<GlbPart[]> {
  const bytes = new Uint8Array(open),
    length = new DataView(open).getUint32(0, true);
  const parts = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as Packed[];
  let at = 4 + length;
  /** The next row of whole numbers: its low bytes, then its high ones. */
  const lay = (count: number) => {
    const row = new Uint16Array(count);
    for (let i = 0; i < count; i++) row[i] = bytes[at + i] | (bytes[at + count + i] << 8);
    at += count * 2;
    return row;
  };
  /** The same, each number written as the way from the last one, round from 65535 to 0. */
  const steps = (count: number) => {
    const row = new Int32Array(count);
    for (let i = 0, last = 0; i < count; i++) {
      const way = bytes[at + i] | (bytes[at + count + i] << 8);
      last = (last + (way & 1 ? -(way >> 1) - 1 : way >> 1)) & 65535;
      row[i] = last;
    }
    at += count * 2;
    return row;
  };
  const out: GlbPart[] = [];
  for (const p of parts) {
    const n = p.corners,
      indices = Uint16Array.from(steps(p.indices)),
      place = lay(n);
    yield;
    // Written as how far back from the next new place.
    for (let i = 0, next = 0; i < n; i++) if ((place[i] = next - place[i]) === next) next++;
    const positions = new Float32Array(n * 3),
      normals = new Float32Array(n * 3),
      uvs = new Float32Array(n * 2),
      colors = new Float32Array(n * 4);
    for (let k = 0; k < 3; k++) {
      const row = steps(p.places);
      for (let i = 0; i < n; i++) positions[i * 3 + k] = row[place[i]] * p.unit + p.from[k];
      yield;
    }
    for (let k = 0; k < 3; k++) {
      const row = steps(n);
      for (let i = 0; i < n; i++) normals[i * 3 + k] = signed(row[i]) / p.slope;
      yield;
    }
    const on = lay(n);
    let loose = 0;
    for (let i = 0; i < n; i++) if (!on[i]) loose++;
    for (let k = 0; k < 2; k++) {
      const row = steps(loose);
      for (let i = 0, next = 0; i < n; i++) {
        const m = p.sheets[on[i] - 1];
        uvs[i * 2 + k] = m
          ? positions[i * 3] * m[k] + positions[i * 3 + 1] * m[2 + k] + positions[i * 3 + 2] * m[4 + k] + m[6 + k]
          : row[next++] / p.fine;
      }
      yield;
    }
    const green = steps(n),
      red = p.grey ? undefined : steps(n),
      blue = p.grey ? undefined : steps(n),
      clear = p.clear ? steps(n) : undefined;
    // Colours lie in the steps the eye sees, grey ones as they are.
    const tone = Float32Array.from({ length: p.tones + 1 }, (_, v) => (v / p.tones) ** (p.grey ? 1 : 2.2));
    for (let i = 0; i < n; i++) {
      const g = green[i];
      colors[i * 4] = tone[red ? g + signed(red[i]) : g];
      colors[i * 4 + 1] = tone[g];
      colors[i * 4 + 2] = tone[blue ? g + signed(blue[i]) : g];
      colors[i * 4 + 3] = clear ? clear[i] / p.tones : 1;
    }
    yield;
    const others: Record<string, Uint8Array> = {};
    for (const [name, wide] of Object.entries(p.more ?? {})) {
      const values = (others[name] = new Uint8Array(n * wide));
      for (let k = 0; k < wide; k++) {
        const row = steps(n);
        for (let i = 0; i < n; i++) values[i * wide + k] = row[i];
        yield;
      }
    }
    out.push({ group: p.group, material: p.material, positions, normals, uvs, colors, indices, others, extras: p.extras });
  }
  return out;
}
const signed = (v: number) => (v > 32767 ? v - 65536 : v);
