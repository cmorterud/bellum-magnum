import * as pc from "playcanvas";
import { describe, expect, it, vi } from "vitest";
import { onCard, withCard } from "./card.fixture";
import { onCardOnly } from "./give-back";
import { StillCasters } from "./still-casters";
import { cameraOver, drawnBy, multiDrawDevice, stillCasters } from "./still-casters.fixture";
import { patchStamp } from "./mesh-math";
import { distantBlockRules } from "./distant-block";
import { boxesGeometry, terrainBlockKey, terrainBlockRules, TerrainBlocks, type TerrainPatchArrays } from "./terrain-blocks";

describe("terrain blocks", () => {
  it("groups 4 x 4 patches per block, negative keys included", () => {
    expect(terrainBlockKey("0,0")).toBe("0,0");
    expect(terrainBlockKey("3,3")).toBe("0,0");
    expect(terrainBlockKey("4,-1")).toBe("1,-1");
    expect(terrainBlockKey("-4,-5")).toBe("-1,-2");
    expect(terrainBlockKey("-1,0")).toBe("-1,0");
  });
});

// A patch as `quads` separate quads, every number of it its own.
let serial = 0;
const patch = (quads: number, tangents = true): TerrainPatchArrays => {
  const numbers = (n: number) => Float32Array.from({ length: n }, () => ++serial),
    // Directions and colours, as the card keeps them in a byte or two.
    shares = (n: number) => Float32Array.from({ length: n }, () => (++serial % 128) / 127);
  return {
    positions: numbers(quads * 12),
    normals: shares(quads * 12),
    uvs: numbers(quads * 8),
    tangents: tangents ? shares(quads * 16) : undefined,
    colors: shares(quads * 16),
    indices: Array.from({ length: quads * 6 }, (_, i) => Math.floor(i / 6) * 4 + [0, 1, 2, 0, 2, 3][i % 6]),
  };
};
function ground(thinned = false) {
  const device = withCard(multiDrawDevice()),
    scene = new pc.Scene(device),
    layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(layer);
  const material = new pc.StandardMaterial(),
    casters = new StillCasters({ graphicsDevice: device, scene } as unknown as pc.AppBase),
    entity = (name: string) => {
      const e = new pc.Entity(name);
      e.addComponent = ((_: string, options: object) => Object.assign(e, { render: { layers: [pc.LAYERID_WORLD], ...options } })) as never;
      return e;
    };
  return { layer, device, blocks: new TerrainBlocks(device, entity, () => material, casters, thinned) };
}
const blockOf = (blocks: TerrainBlocks) => blocks.blockOf("0,0")!;
// Every corner drawn, triangle by triangle, with all that is known of it.
function drawn(blocks: TerrainBlocks) {
  const { mesh } = blockOf(blocks),
    buffer = mesh.vertexBuffer,
    index = mesh.indexBuffer[0]!,
    memory = onCard(index),
    indices = index.format === pc.INDEXFORMAT_UINT32 ? new Uint32Array(memory) : new Uint16Array(memory),
    all = [...buffer.format.elements].map(({ offset, numComponents, dataType }) => ({
      size: numComponents,
      data: new pc.typedArrayTypes[dataType](onCard(buffer), offset, buffer.numVertices * numComponents),
    }));
  return [...indices.subarray(0, mesh.primitive[0].count)].map((v) =>
    all.flatMap(({ size, data }) => [...data.subarray(v * size, (v + 1) * size)]),
  );
}
const cast = (layer: pc.Layer) => stillCasters(layer).flatMap((c) => drawnBy(c, cameraOver(Infinity)).corners);

describe("a block of ground", () => {
  it("gives back the memory of arrays that are its own once they are replaced", () => {
    const { blocks } = ground(),
      first = patch(2),
      size = (a: TerrainPatchArrays) => (a.positions as Float32Array).buffer.byteLength,
      again = { ...first, positions: Float32Array.from(first.positions) },
      next = patch(2),
      shared = patch(2);
    blocks.set("0,0", first, true);
    blocks.flush();
    const before = drawn(blocks);
    // The same ground again: what came is dropped, what is drawn stays.
    blocks.set(
      "0,0",
      {
        ...again,
        normals: Float32Array.from(first.normals),
        uvs: Float32Array.from(first.uvs),
        tangents: Float32Array.from(first.tangents!),
        colors: Float32Array.from(first.colors),
      },
      true,
    );
    expect(size(again)).toBe(0);
    expect(size(first)).toBeGreaterThan(0);
    blocks.flush();
    expect(drawn(blocks)).toEqual(before);
    blocks.set("0,0", next, true);
    expect(size(first)).toBe(0);
    blocks.set("0,0", shared);
    expect(size(next)).toBe(0);
    // Arrays the caller still reads are left alone.
    blocks.set("0,0", patch(2));
    expect(size(shared)).toBeGreaterThan(0);
    blocks.flush();
    expect(drawn(blocks)).toHaveLength(12);
  });

  it("draws its patches in key order, whatever order they came in", () => {
    const { blocks } = ground(),
      a = patch(1),
      b = patch(2);
    blocks.set("1,0", b);
    blocks.set("0,0", a);
    expect(blocks.flush()).toBe(1);
    const corners = drawn(blocks);
    expect(corners).toHaveLength(18);
    expect(corners[0].slice(0, 3)).toEqual(Array.from(a.positions).slice(0, 3));
    expect(corners[6].slice(0, 3)).toEqual(Array.from(b.positions).slice(0, 3));
  });

  it("does nothing when a patch comes back unchanged", () => {
    const { blocks } = ground(),
      a = patch(3);
    blocks.set("0,0", a);
    blocks.flush();
    blocks.set("0,0", { ...a, positions: Float32Array.from(a.positions), indices: [...(a.indices as number[])] });
    expect(blocks.flush()).toBe(0);
  });

  it("sends only the patch that changed", () => {
    const { blocks, device } = ground(),
      { gl } = device as unknown as { gl: { bufferSubData(target: number, at: number, part: ArrayBufferView): void } };
    for (let i = 0; i < 4; i++) blocks.set(`${i},0`, patch(10));
    blocks.flush();
    const { mesh } = blockOf(blocks),
      buffer = mesh.vertexBuffer,
      vertices = vi.spyOn(gl, "bufferSubData"),
      indices = vi.spyOn(mesh.indexBuffer[0]!, "unlock");
    blocks.set("2,0", patch(10));
    blocks.flush();
    expect(vertices.mock.calls.reduce((sum, [, , part]) => sum + part.byteLength, 0)).toBe(buffer.numBytes / 4);
    expect(indices).not.toHaveBeenCalled();
    expect(mesh.vertexBuffer).toBe(buffer);
  });

  it("casts only the patches within a shadow camera's reach", () => {
    const { blocks, layer } = ground(),
      at = (x: number, quads = 1) => ({ ...patch(quads), positions: new Float32Array(quads * 12).fill(x) }),
      near = (reach: number) => [...new Set(stillCasters(layer).flatMap((c) => drawnBy(c, cameraOver(reach)).corners.map(([x]) => x)))];
    [0, 10, 20, 30].forEach((x, i) => blocks.set(`${i},0`, at(x)));
    blocks.flush();
    blocks.flush();
    expect(near(15)).toEqual([0, 10]);
    expect(near(100)).toEqual([0, 10, 20, 30]);
    // One moves out of reach where it is, and one grows out of its room and comes near.
    blocks.set("1,0", at(40));
    blocks.flush();
    expect(near(21)).toEqual([0, 20]);
    blocks.set("3,0", at(5, 3));
    blocks.flush();
    blocks.flush();
    expect(near(21)).toEqual([0, 20, 5]);
  });

  it("draws and casts the same through many changes as a block made fresh", () => {
    const { blocks, layer } = ground(),
      now = new Map<string, TerrainPatchArrays>();
    let random = 7;
    const next = (n: number) => (random = (random * 16807) % 2147483647) % n;
    let kept = 0,
      buffer: unknown;
    for (let turn = 0; turn < 80; turn++) {
      for (let i = next(3); i >= 0; i--) {
        const key = `${next(4)},${next(4)}`,
          before = now.get(key);
        // Cut finer, or the same cut at new heights. Now and then one without tangents.
        now.set(key, patch(before && next(2) ? before.indices.length / 6 : 1 + next(60), turn < 60 || next(4) > 0));
        blocks.set(key, now.get(key)!);
      }
      blocks.flush();
      const { mesh } = blockOf(blocks);
      if (mesh.vertexBuffer === buffer) kept++;
      buffer = mesh.vertexBuffer;
      if (turn % 8 && turn < 60) continue;
      const fresh = ground();
      for (const [key, arrays] of now) fresh.blocks.set(key, arrays);
      fresh.blocks.flush();
      expect(drawn(blocks)).toEqual(drawn(fresh.blocks));
      expect(cast(layer)).toEqual(cast(fresh.layer));
      expect(cast(layer)).toHaveLength(mesh.primitive[0].count);
      expect(mesh.aabb.center).toEqual(blockOf(fresh.blocks).mesh.aabb.center);
      expect(mesh.aabb.halfExtents).toEqual(blockOf(fresh.blocks).mesh.aabb.halfExtents);
    }
    // Most changes find room.
    expect(kept).toBeGreaterThan(40);
  });

  it("makes one block new buffers a frame in battle, and its shadow's the frame after", () => {
    const { blocks, layer } = ground();
    const keys = ["0,0", "4,0", "8,0"];
    for (const key of keys) blocks.set(key, patch(4));
    blocks.flush();
    expect(blocks.step()).toBe(false);
    const buffers = () => keys.map((key) => blocks.blockOf(key)!.mesh.vertexBuffer),
      cut = keys.map(() => patch(9)),
      made = () => buffers().filter((b, i) => b !== before[i]).length,
      before = buffers();
    keys.forEach((key, i) => blocks.set(key, cut[i]));
    let shown = 0,
      shadows = cast(layer).length,
      frames = 0;
    while (blocks.step()) {
      // One block's new buffers or one block's shadow, never both.
      const more = made() - shown,
        darker = cast(layer).length !== shadows;
      expect(more).toBeLessThanOrEqual(1);
      expect(more === 1 && darker).toBe(false);
      shown = made();
      shadows = cast(layer).length;
      // A change to a block whose shadow is still to come goes into both.
      if (more && shown === 2) blocks.set("4,0", (cut[1] = patch(9)));
      expect(++frames).toBeLessThan(20);
    }
    expect(shown).toBe(3);
    const fresh = ground();
    keys.forEach((key, i) => fresh.blocks.set(key, cut[i]));
    fresh.blocks.flush();
    const sorted = (l: pc.Layer) => cast(l).map(String).sort();
    expect(sorted(layer)).toEqual(sorted(fresh.layer));
  });

  it("keeps no copy of its corners, and sends them all again when the card was away", () => {
    const { blocks } = ground();
    blocks.set("0,0", patch(3));
    blocks.set("1,0", patch(2));
    blocks.flush();
    blocks.step();
    blocks.set("1,0", patch(2));
    blocks.step();
    const before = drawn(blocks),
      buffer = blockOf(blocks).mesh.vertexBuffer as pc.VertexBuffer & { loseContext(): void; restoreContext(): void };
    expect(onCardOnly(buffer)).toBe(true);
    buffer.loseContext();
    buffer.restoreContext();
    expect(drawn(blocks)).toEqual(before);
    blocks.destroy();
  });
  it("lays a block out over several frames in battle, showing the old ground until then", () => {
    const { blocks, layer, device } = ground(),
      keys = Array.from({ length: 16 }, (_, i) => `${i % 4},${Math.floor(i / 4)}`),
      now = new Map(keys.map((key) => [key, patch(4)])),
      change = (key: string, n: number) => {
        now.set(key, patch(n));
        blocks.set(key, now.get(key)!);
      };
    for (const [key, p] of now) blocks.set(key, p);
    blocks.flush();
    const before = blockOf(blocks).mesh.vertexBuffer,
      old = drawn(blocks),
      count = device.buffers.size;
    change("0,0", 9);
    let frames = 0;
    while (blockOf(blocks).mesh.vertexBuffer === before) {
      expect(drawn(blocks)).toEqual(old);
      expect(blocks.step()).toBe(true);
      // More of it changes while it is on its way: it is begun again.
      if (++frames === 2) change("3,3", 9);
      expect(frames).toBeLessThan(12);
    }
    expect(frames).toBe(2 + 5);
    while (blocks.step());
    // What was given up is not kept.
    expect(device.buffers.size).toBe(count);
    const fresh = ground();
    for (const [key, p] of now) fresh.blocks.set(key, p);
    fresh.blocks.flush();
    expect(drawn(blocks)).toEqual(drawn(fresh.blocks));
    expect(cast(layer)).toEqual(cast(fresh.layer));
  });

  it("does not put a block off for ever that changes every frame", () => {
    const { blocks } = ground();
    blocks.set("0,0", patch(4));
    blocks.flush();
    const before = blockOf(blocks).mesh.vertexBuffer;
    let frames = 0;
    while (blockOf(blocks).mesh.vertexBuffer === before && frames < 20) {
      blocks.set("0,0", patch(9 + frames));
      blocks.step();
      frames++;
    }
    expect(frames).toBe(terrainBlockRules.begins + 1);
  });

  it("goes by a patch's stamp where it has one", () => {
    const { blocks } = ground(),
      { positions, normals, uvs, colors, indices } = patch(4),
      arrays = [positions, normals, uvs, colors].map((a) => Float32Array.from(a)),
      stamped = (by: number) => {
        const [p, n, u, c] = arrays.map((a) => a.slice()),
          list = Uint16Array.from(indices);
        p[1] += by;
        return {
          positions: p,
          normals: n,
          uvs: u,
          colors: c,
          indices: list,
          stamp: [patchStamp(p, n, u, c, list), patchStamp(list)] as const,
        };
      };
    blocks.set("0,0", stamped(0), true);
    blocks.flush();
    blocks.set("0,0", stamped(0), true);
    expect(blocks.flush()).toBe(0);
    blocks.set("0,0", stamped(1), true);
    expect(blocks.flush()).toBe(1);
    expect(patchStamp(new Uint16Array(3))).not.toBe(patchStamp(new Uint16Array(4)));
  });

  it("counts past 65,535 corners", () => {
    const { blocks } = ground();
    blocks.set("0,0", patch(17000));
    blocks.flush();
    expect(blockOf(blocks).mesh.indexBuffer[0]!.format).toBe(pc.INDEXFORMAT_UINT32);
    expect(drawn(blocks).at(-1)!.slice(0, 1)).toEqual([[...blockOf(blocks).parts.get("0,0")!.positions].at(-3)]);
  });
});

describe("boxes geometry", () => {
  it("places unit boxes by transform with outward normals", () => {
    const m = new pc.Mat4().setTRS(new pc.Vec3(2, 0, 0), new pc.Quat(), new pc.Vec3(2, 1, 1));
    const box = boxesGeometry([m]);
    expect(box.positions.length).toBe(24 * 3);
    expect(box.indices.length).toBe(36);
    const xs = box.positions.filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeCloseTo(1);
    expect(Math.max(...xs)).toBeCloseTo(3);
    // Each face's first triangle winds counter-clockwise seen from outside.
    for (let f = 0; f < 6; f++) {
      const [a, b, c] = box.indices.slice(f * 6, f * 6 + 3).map((i) => new pc.Vec3(...box.positions.slice(i * 3, i * 3 + 3)));
      const n = new pc.Vec3().cross(b.clone().sub(a), c.clone().sub(a)).normalize();
      const normal = new pc.Vec3(...box.normals.slice(box.indices[f * 6] * 3, box.indices[f * 6] * 3 + 3));
      expect(n.dot(normal)).toBeCloseTo(1);
    }
  });
});

describe("ground seen from far off", () => {
  // A patch of 8 m in the finest quads, `y` high.
  const level = (y: number): TerrainPatchArrays => {
    const at: number[] = [];
    for (let x = 0; x < 8; x += 0.25)
      for (let z = 0; z < 8; z += 0.25) at.push(x, y, z, x, y, z + 0.25, x + 0.25, y, z + 0.25, x + 0.25, y, z);
    const n = at.length / 3;
    return {
      positions: at,
      normals: at,
      uvs: Array.from({ length: n * 2 }, () => 0),
      colors: Array.from({ length: n * 4 }, () => y),
      indices: Array.from({ length: n * 1.5 }, (_, i) => Math.floor(i / 6) * 4 + [0, 1, 2, 0, 2, 3][i % 6]),
    };
  };
  const near = { x: 4, z: 4 },
    far = { x: 9 + distantBlockRules.from, z: 4 },
    drawnMesh = (blocks: TerrainBlocks) => blockOf(blocks).entity.render!.meshInstances[0].mesh!;

  it("draws fewer triangles there, of the same corners, and all of them again up close", () => {
    const { blocks } = ground(true);
    blocks.set("0,0", level(1));
    blocks.flush();
    blocks.lookFrom(near);
    const all = drawnMesh(blocks).primitive[0].count;
    blocks.lookFrom(far);
    expect(drawnMesh(blocks).primitive[0].count).toBeLessThan(all / 10);
    expect(drawnMesh(blocks).vertexBuffer).toBe(blockOf(blocks).mesh.vertexBuffer);
    // Through a sight it is near again.
    blocks.lookFrom(far, 0.3);
    expect(drawnMesh(blocks).primitive[0].count).toBe(all);
    blocks.destroy();
  });
  it("never draws old triangles after a shell: the ground in full until the new ones are made", () => {
    const { blocks } = ground(true);
    blocks.set("0,0", level(1));
    blocks.set("1,0", level(1));
    blocks.flush();
    blocks.lookFrom(far);
    const mesh = drawnMesh(blocks);
    // More corners than before: the block gets new buffers.
    const deeper = level(0.5);
    blocks.set("0,0", {
      ...deeper,
      positions: [...(deeper.positions as number[]), 1, 0, 1, 1, 0, 2, 2, 0, 2],
      normals: [...(deeper.normals as number[]), 1, 0, 1, 1, 0, 2, 2, 0, 2],
      uvs: [...(deeper.uvs as number[]), 0, 0, 0, 0, 0, 0],
      colors: [...(deeper.colors as number[]), 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    });
    blocks.lookFrom(far);
    expect(drawnMesh(blocks)).toBe(blockOf(blocks).mesh);
    for (let i = 0; blocks.waiting; i++) {
      expect(i).toBeLessThan(20);
      blocks.step();
      blocks.lookFrom(far);
    }
    expect(drawnMesh(blocks)).toBe(mesh);
    expect(mesh.vertexBuffer).toBe(blockOf(blocks).mesh.vertexBuffer);
    const index = mesh.indexBuffer[0]!,
      memory = index.lock() as ArrayBuffer,
      used = index.format === pc.INDEXFORMAT_UINT32 ? new Uint32Array(memory) : new Uint16Array(memory),
      heights = new Float32Array(mesh.vertexBuffer.lock() as ArrayBuffer, 0, mesh.vertexBuffer.numVertices * 3);
    expect(new Set([...used.subarray(0, mesh.primitive[0].count)].map((v) => heights[v * 3 + 1]))).toEqual(new Set([0.5, 1]));
    blocks.destroy();
  });
  it("is left alone where the ground is not thinned", () => {
    const { blocks } = ground();
    blocks.set("0,0", level(1));
    blocks.flush();
    blocks.lookFrom(far);
    expect(drawnMesh(blocks)).toBe(blockOf(blocks).mesh);
    expect(blocks.waiting).toBe(false);
  });
});
