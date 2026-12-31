// Reads a model packed by art/pack.py: glTF's binary form, whole numbers for
// decimals. Small and free of the engine, so tools and the kit screen can read
// the same file.
export interface GlbPart {
  /** What it belongs to on the weapon: "body", "bolt", "magazine". */
  group: string;
  material: string;
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}
interface Doc {
  nodes: { name: string; mesh?: number; translation?: number[]; scale?: number[] }[];
  meshes: {
    primitives: { attributes: Record<string, number>; indices: number; material: number; extras?: { uv?: number; gamma?: number } }[];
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
  5120: { bytes: 1, most: 127, get: (d: DataView, at: number) => d.getInt8(at) },
  5121: { bytes: 1, most: 255, get: (d: DataView, at: number) => d.getUint8(at) },
  5122: { bytes: 2, most: 32767, get: (d: DataView, at: number) => d.getInt16(at, true) },
  5123: { bytes: 2, most: 65535, get: (d: DataView, at: number) => d.getUint16(at, true) },
  5125: { bytes: 4, most: 1, get: (d: DataView, at: number) => d.getUint32(at, true) },
  5126: { bytes: 4, most: 1, get: (d: DataView, at: number) => d.getFloat32(at, true) },
} as Record<number, { bytes: number; most: number; get: (d: DataView, at: number) => number }>;
const widths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function readGlb(file: ArrayBuffer): GlbPart[] {
  const head = new DataView(file);
  if (head.getUint32(0, true) !== 0x46546c67) throw Error("Not a glTF model");
  const jsonLength = head.getUint32(12, true),
    doc = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, jsonLength))) as Doc,
    data = new DataView(file, 28 + jsonLength);
  const read = (index: number, scale = 1, add: number[] = []) => {
    const a = doc.accessors[index],
      view = doc.bufferViews[a.bufferView],
      kind = kinds[a.componentType],
      width = widths[a.type],
      stride = view.byteStride ?? width * kind.bytes,
      by = a.normalized ? scale / kind.most : scale,
      out = new Array<number>(a.count * width);
    for (let i = 0; i < a.count; i++)
      for (let k = 0; k < width; k++)
        out[i * width + k] = kind.get(data, (view.byteOffset ?? 0) + i * stride + k * kind.bytes) * by + (add[k] ?? 0);
    return out;
  };
  return doc.nodes.flatMap((node) =>
    node.mesh === undefined
      ? []
      : doc.meshes[node.mesh].primitives.map((p) => ({
          group: node.name,
          material: doc.materials[p.material].name,
          positions: read(p.attributes.POSITION, node.scale?.[0], node.translation),
          normals: read(p.attributes.NORMAL),
          uvs: read(p.attributes.TEXCOORD_0, p.extras?.uv),
          colors: read(p.attributes.COLOR_0).map((v) => v ** (p.extras?.gamma ?? 1)),
          indices: read(p.indices),
        })),
  );
}
