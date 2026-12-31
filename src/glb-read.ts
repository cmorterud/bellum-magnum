// Reads a model packed by art/pack.py: glTF's binary form, whole numbers for
// decimals. Small and free of the engine, so tools and the kit screen can read
// the same file, and quick enough for the page: a millisecond or two a model.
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
  indices: Uint16Array | Uint32Array;
  /** What else the file says a vertex: "JOINTS_0", "_SHADE_0". */
  others: Record<string, Float32Array>;
  extras: Record<string, unknown>;
}
interface Doc {
  nodes: { name: string; mesh?: number; translation?: number[]; scale?: number[] }[];
  meshes: {
    primitives: {
      attributes: Record<string, number>;
      indices: number;
      material: number;
      extras?: { uv?: number; gamma?: number; [more: string]: unknown };
    }[];
  }[];
  materials: { name: string }[];
  accessors: {
    bufferView: number;
    componentType: number;
    count: number;
    type: "SCALAR" | "VEC2" | "VEC3" | "VEC4";
    normalized?: boolean;
  }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
}
const kinds = {
  5120: { Numbers: Int8Array, most: 127 },
  5121: { Numbers: Uint8Array, most: 255 },
  5122: { Numbers: Int16Array, most: 32767 },
  5123: { Numbers: Uint16Array, most: 65535 },
  5125: { Numbers: Uint32Array, most: 1 },
  5126: { Numbers: Float32Array, most: 1 },
} as const;
const widths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function readGlb(file: ArrayBuffer): GlbPart[] {
  const head = new DataView(file);
  if (head.getUint32(0, true) !== 0x46546c67) throw Error("Not a glTF model");
  const jsonLength = head.getUint32(12, true),
    doc = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, jsonLength))) as Doc;
  /** The numbers as they lie in the file, and how far apart. */
  const raw = (index: number) => {
    const a = doc.accessors[index],
      view = doc.bufferViews[a.bufferView],
      { Numbers, most } = kinds[a.componentType as keyof typeof kinds],
      width = widths[a.type],
      step = (view.byteStride ?? width * Numbers.BYTES_PER_ELEMENT) / Numbers.BYTES_PER_ELEMENT;
    const from = new Numbers(file, 28 + jsonLength + (view.byteOffset ?? 0), (a.count - 1) * step + width);
    return { from, step, width, count: a.count, most: a.normalized ? most : 1 };
  };
  const read = (index: number, scale = 1, add: readonly number[] = []) => {
    const { from, step, width, count, most } = raw(index),
      by = scale / most,
      out = new Float32Array(count * width);
    for (let k = 0; k < width; k++) {
      const more = add[k] ?? 0;
      for (let i = 0; i < count; i++) out[i * width + k] = from[i * step + k] * by + more;
    }
    return out;
  };
  const paint = (index: number, gamma = 1) => {
    const { from, step, width, count, most } = raw(index),
      out = new Float32Array(count * width),
      level = Float32Array.from({ length: 256 }, (_, v) => (v / 255) ** gamma);
    for (let i = 0; i < count; i++)
      for (let k = 0; k < width; k++) out[i * width + k] = level[Math.round((from[i * step + k] / most) * 255)];
    return out;
  };
  const none = new Float32Array(0),
    usual = ["POSITION", "NORMAL", "TEXCOORD_0", "COLOR_0"];
  return doc.nodes.flatMap((node) =>
    node.mesh === undefined
      ? []
      : doc.meshes[node.mesh].primitives.map((p) => ({
          group: node.name,
          material: doc.materials[p.material].name,
          positions: read(p.attributes.POSITION, node.scale?.[0], node.translation),
          normals: p.attributes.NORMAL === undefined ? none : read(p.attributes.NORMAL),
          uvs: p.attributes.TEXCOORD_0 === undefined ? none : read(p.attributes.TEXCOORD_0, p.extras?.uv),
          colors: paint(p.attributes.COLOR_0, p.extras?.gamma),
          indices: raw(p.indices).from.slice() as Uint16Array | Uint32Array,
          others: Object.fromEntries(
            Object.entries(p.attributes)
              .filter(([name]) => !usual.includes(name))
              .map(([name, index]) => [name, read(index)]),
          ),
          extras: p.extras ?? {},
        })),
  );
}
