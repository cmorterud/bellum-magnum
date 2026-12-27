// A mill stream as it is seen: peaty water that thins to nothing on its banks,
// flecked where it runs over the stones, and the stones themselves, in the bed
// and along both sides. Fetched with the maps that have one (ride-kit.ts).
import * as pc from "playcanvas";
import { lookNoise } from "../battlefield-look";
import { coastalWaterNormals } from "../coastal-scenery";
import { addStone, type Painted } from "../loose-stone";
import { groundHeight } from "../map";
import type { Renderer } from "../rendering";
import { streamRibbons, streamRules } from "../streams";
import { color } from "./shared";

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453;
  return s - Math.floor(s);
};
/** How far each side of the middle the water is drawn; it meets the bank before that. */
const reach = 2.15,
  across = 8,
  /** Stones share a mesh over this many samples of the ribbon, and a shell clears the lot. */
  stretch = 7;

export function buildStreams(self: Renderer) {
  const { map } = self,
    line = streamRibbons(map);
  if (!line.indices.length) return;
  const positions: number[] = [],
    colors: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    count = line.positions.length / 6,
    joined = new Set(line.indices.filter((_, i) => i % 6 === 1).map((i) => i / 2));
  const beds: { x: number; z: number; out: Painted }[] = [];
  for (let i = 0; i < count; i++) {
    const [ax, y, az, bx, , bz] = line.positions.slice(i * 6, i * 6 + 6),
      x = (ax + bx) / 2,
      z = (az + bz) / 2,
      sx = (bx - ax) / (2 * streamRules.half),
      sz = (bz - az) / (2 * streamRules.half),
      along = line.uvs[i * 4 + 1];
    for (let k = 0; k <= across; k++) {
      const off = ((k / across) * 2 - 1) * reach,
        px = x + sx * off,
        pz = z + sz * off,
        deep = y - groundHeight(px, pz, map),
        body = Math.max(0, Math.min(1, deep / 0.3));
      positions.push(px, y, pz);
      // Amber over the shallows, dark over the bed.
      colors.push(1.25 - body * 0.55, 1.05 - body * 0.4, 0.78 - body * 0.23, Math.min(1, body * 1.5) * 0.93);
      uvs.push(off / 2.4, along / 1.2);
      if (k && joined.has(i)) {
        const a = i * (across + 1) + k,
          b = a - across - 1;
        indices.push(b - 1, a - 1, b, b, a - 1, a);
      }
    }
    if (!joined.has(i) || !beds.length || i % stretch === 0)
      beds.push({ x, z, out: { positions: [], normals: [], colors: [], indices: [] } });
    const { out } = beds[beds.length - 1];
    for (let n = 0; n < 5; n++) {
      const seed = i * 7 + n,
        roll = hash(seed),
        size = 0.1 + hash(seed + 0.3) ** 3 * 0.5,
        // Most lie along the edges, where the spates leave them.
        off = roll < 0.7 ? (roll < 0.35 ? -1 : 1) * (1.15 + hash(seed + 0.6) * 1.1) : (hash(seed + 0.6) - 0.5) * 2,
        px = x + sx * off + (hash(seed + 0.8) - 0.5) * 0.7,
        pz = z + sz * off + (hash(seed + 0.9) - 0.5) * 0.7,
        ground = groundHeight(px, pz, map),
        wet = ground + size * 0.25 < y,
        tone = (wet ? 0.1 : 0.19) * (0.8 + hash(seed + 0.4) * 0.4);
      addStone(
        out,
        { x: px, y: ground - size * 0.1, z: pz },
        [size * 1.35, size * 0.62, size],
        hash(seed + 0.2) * 6.3,
        [tone, tone * 0.97, tone * 0.88],
        seed,
      );
    }
  }
  const root = self.joint("streams", self.mapRoot),
    mesh = new pc.Mesh(self.app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.setNormals(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)));
  mesh.setColors(colors);
  mesh.setUvs(0, uvs);
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  root.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, streamMaterial(self), root)], castShadows: false });
  const previous = self.batchGroup;
  for (const bed of beds) {
    if (!bed.out.indices.length) continue;
    self.batchGroup = self.worldBatch(self.boardBatch, bed.x, bed.z, 64);
    const stones = new pc.Mesh(self.app.graphicsDevice),
      e = self.joint("stream stones", self.mapRoot);
    stones.setPositions(bed.out.positions);
    stones.setNormals(bed.out.normals);
    stones.setColors(bed.out.colors);
    stones.setIndices(bed.out.indices);
    stones.update(pc.PRIMITIVE_TRIANGLES);
    e.addComponent("render", {
      meshInstances: [new pc.MeshInstance(stones, self.paintedMaterial(), e)],
      castShadows: false,
      batchGroupId: self.batchGroup,
    });
    self.groundDecor.push({ root: e, x: bed.x, z: bed.z, radius: 3, batched: true });
  }
  self.batchGroup = previous;
}

/** Dark water with pale threads drawn out along the current. */
export function streamPixels(size = 256) {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i += 4) {
      const u = x / size,
        v = y / size,
        bend = lookNoise(u * 4, v * 4, 4) * 0.12,
        thread = lookNoise((u + bend) * 26, v * 2.6, 1024) * 0.7 + lookNoise((u + bend) * 60, v * 7, 1024) * 0.3,
        gather = lookNoise(u * 3 + 7, v * 3 + 7, 1024),
        // Fades out toward the tile's ends, so that it repeats without a seam.
        seam = Math.min(1, Math.min(v, 1 - v) * 7, Math.min(u, 1 - u) * 7),
        foam = Math.max(0, thread - 0.56) * Math.max(0, gather - 0.3) * 4.2 * seam;
      out[i] = 58 + Math.min(1, foam) * 150;
      out[i + 1] = 56 + Math.min(1, foam) * 154;
      out[i + 2] = 36 + Math.min(1, foam) * 160;
      out[i + 3] = 255;
    }
  return out;
}
function streamMaterial(self: Renderer) {
  if (self.streamFlow) return self.streamFlow.material;
  const m = new pc.StandardMaterial();
  m.diffuseMap = self.texture("stream water", 256, 256, () => streamPixels());
  m.diffuseMap.srgb = true;
  m.diffuseVertexColor = true;
  m.opacityVertexColor = true;
  m.opacityVertexColorChannel = "a";
  m.specular = color("#4a5353");
  m.gloss = 0.78;
  m.normalMap = self.texture("coastal ripples", 256, 256, () => coastalWaterNormals());
  m.normalMapTiling.set(3.3, 2.4);
  m.bumpiness = 0.55;
  m.blendType = pc.BLEND_NORMAL;
  m.depthWrite = false;
  m.update();
  self.streamFlow = { material: m, time: 0, pending: 0 };
  return m;
}
