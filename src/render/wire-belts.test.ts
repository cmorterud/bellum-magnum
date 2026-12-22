import { expect, test, vi } from "vitest";
import * as pc from "playcanvas";
import { WorldCollision } from "../collision-world";
import { grenadeExplosionProfile } from "../destruction";
import { groundHeight } from "../map";
import { Game } from "../simulation";
import { trenchMap } from "../trench-map";
import { WireBelts } from "./wire-belts";

function scene() {
  const device = new pc.NullGraphicsDevice(),
    app = new pc.AppBase({ id: "wire belts" } as unknown as HTMLCanvasElement),
    options = new pc.AppOptions();
  options.graphicsDevice = device;
  options.componentSystems = [pc.RenderComponentSystem];
  options.devtools = false;
  app.init(options);
  const material = new pc.StandardMaterial();
  const build = (map: Game["map"]) => {
    const root = new pc.Entity("wire belts", app);
    app.root.addChild(root);
    return new WireBelts(map, device, root, { posts: material, strands: material });
  };
  return { build, destroy: () => app.destroy() };
}
const meshes = (belts: WireBelts) => belts.root.render!.meshInstances.map((m) => m.mesh!);
const vertices = (belts: WireBelts) => meshes(belts).map((m) => [...new Float32Array(m.vertexBuffer!.lock() as ArrayBuffer)]);

test("cut wire is laid again in its own place, exactly as if all the wire had been made after the blast", () => {
  const { build, destroy } = scene(),
    g = new Game(new WorldCollision(trenchMap), false, 30, 42, undefined, { map: trenchMap, ambientArtillery: false }),
    target = trenchMap.wireBelts!.find((b) => !b.broken && b.team === "red")!;
  try {
    const belts = build(g.map),
      before = vertices(belts);
    g.explode({ x: target.x, y: groundHeight(target.x, target.z, g.map) + 0.05, z: target.z }, -1, null, grenadeExplosionProfile);
    expect(g.map.destruction!.wire?.[target.id]).toBe(true);
    // What the graphics card holds: only what is sent to it changes.
    const card = meshes(belts).map((m) => new Uint8Array((m.vertexBuffer!.lock() as ArrayBuffer).slice(0)));
    let bytes = 0;
    const sent = vi.spyOn(pc.VertexBuffer.prototype, "unlock").mockImplementation(function (this: pc.VertexBuffer, from = 0, length) {
      const data = new Uint8Array(this.lock() as ArrayBuffer).subarray(from, from + (length ?? Infinity));
      card[meshes(belts).findIndex((m) => m.vertexBuffer === this)].set(data, from);
      bytes += data.length;
    });
    expect(belts.relay(g.map, target)).toBe(true);
    sent.mockRestore();
    const after = vertices(belts);
    expect(after).not.toEqual(before);
    expect(card.map((bytes) => [...new Float32Array(bytes.buffer)])).toEqual(after);
    // Only a small part of the wire goes to the graphics card again.
    expect(bytes).toBeLessThan(meshes(belts).reduce((n, m) => n + m.vertexBuffer!.lock().byteLength, 0) / 4);
    // Every triangle and strand that covers anything is the one a full build
    // makes; a cut segment only has more room than it needs.
    const drawn = (b: WireBelts) =>
      meshes(b).map((mesh) => {
        const at: number[] = [],
          corners: number[] = [];
        mesh.getPositions(at);
        const point = (i: number) =>
          at
            .slice(i * 3, i * 3 + 3)
            .map((v) => +v.toFixed(4))
            .join();
        const size = mesh.primitive[0].type === pc.PRIMITIVE_LINES ? 2 : 3;
        if (size === 3) mesh.getIndices(corners);
        else for (let i = 0; i < at.length / 3; i++) corners.push(i);
        const shapes: string[] = [];
        for (let i = 0; i < corners.length; i += size) {
          const shape = corners.slice(i, i + size).map(point);
          if (new Set(shape).size === size) shapes.push(shape.join(" "));
        }
        return shapes;
      });
    expect(drawn(belts)).toEqual(drawn(build(g.map)));
    // New wire is not in these meshes: they must be made again.
    expect(belts.relay({ ...g.map, wireBelts: [...g.map.wireBelts!, { ...target, id: "new" }] }, target)).toBe(false);
  } finally {
    destroy();
  }
});
