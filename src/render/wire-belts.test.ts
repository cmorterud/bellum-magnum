import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test, vi } from "vitest";
import * as pc from "playcanvas";
import { WorldCollision } from "../collision-world";
import { grenadeExplosionProfile } from "../destruction";
import { groundHeight } from "../map";
import { loadPhysics } from "../physics";
import { Game } from "../simulation";
import { villageMap } from "../village-map";
import { trenchMap } from "../ypres-map";
import type { Renderer } from "../rendering";
import { buildWireBelts, setMap } from "./battlefield";
import { WireBelts } from "./wire-belts";

function scene() {
  const device = new pc.NullGraphicsDevice(),
    app = new pc.AppBase({ id: "wire belts" } as unknown as HTMLCanvasElement),
    options = new pc.AppOptions();
  options.graphicsDevice = device;
  options.componentSystems = [pc.RenderComponentSystem];
  options.batchManager = pc.BatchManager;
  options.devtools = false;
  app.init(options);
  const material = new pc.StandardMaterial();
  const build = (map: Game["map"]) => {
    const root = new pc.Entity("wire belts", app);
    app.root.addChild(root);
    return new WireBelts(map, device, root, { posts: material, strands: material });
  };
  return { app, material, build, destroy: () => app.destroy() };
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
    // What an engineer lays goes into a place kept for it, along z or along x.
    const lies = groundHeight(4, 0, g.map),
      laid = ["a", "b"].map((id, i) => ({ id, team: "blue" as const, x: 4 + i * 6, z: 0, w: 3 + i, d: 4 - i }));
    g.map.wireBelts = [...g.map.wireBelts!, ...laid];
    const wiredBefore = drawn(belts).map((shapes) => shapes.length);
    expect(belts.relay(g.map, laid[0])).toBe(true);
    expect(drawn(belts).every((shapes, i) => shapes.length > wiredBefore[i] + 20)).toBe(true);
    for (const m of meshes(belts)) expect(m.aabb.containsPoint(new pc.Vec3(4, lies, 0))).toBe(true);
    // Cut, they give their places up: a battle's worth of wire never needs new meshes.
    for (let i = 0; i < 60; i++) {
      const next = { id: `more-${i}`, team: "red" as const, x: 4, z: 0, w: 3, d: 4 };
      g.map.wireBelts = [...g.map.wireBelts!, next];
      expect(belts.relay(g.map, next)).toBe(true);
      g.map.destruction!.wire![next.id] = true;
      expect(belts.relay(g.map, next)).toBe(true);
    }
  } finally {
    destroy();
  }
});

test("the second battle on a map without wire of its own draws what its first engineer lays", async () => {
  const file = readFileSync(createRequire(import.meta.url).resolve("ammojs-typed/ammo.wasm.wasm"));
  await loadPhysics(`data:application/wasm;base64,${file.toString("base64")}`);
  const { app, material, destroy } = scene();
  // As much of the renderer as the wire and a change of battlefield ask for; the rest takes any call and does nothing.
  const nothing: unknown = new Proxy(() => undefined, { get: () => nothing, apply: () => undefined }),
    root = () => {
      const entity = new pc.Entity("map", app);
      app.root.addChild(entity);
      return entity;
    },
    parts: Record<string, unknown> = {
      app,
      mapRoot: root(),
      wireBelts: undefined,
      casualties: [],
      waterMeshes: [],
      casualtyTemplates: new Map(),
      terrainPatches: new Map(),
      groundWorker: undefined,
      gunnerPlane: undefined,
      joint(name: string, parent: pc.Entity) {
        const entity = new pc.Entity(name, app);
        parent.addChild(entity);
        return entity;
      },
      paintedMaterial: () => material,
      wireMaterial: () => material,
      buildMapSteps: function* () {
        parts.mapRoot = root();
      },
      // Undefined, or the proxy's stand-in would read as a battlefield given up half way.
      halfBuilt: false,
    },
    renderer = new Proxy(parts, { get: (own, key: string) => (key in own ? own[key] : nothing) }) as unknown as Renderer,
    battle = (id: string) => {
      const { map } = new Game(new WorldCollision(villageMap), false, 30, 42, undefined, { map: villageMap, ambientArtillery: false }),
        wire = { id, team: "blue" as const, x: 0, z: 0, w: 3, d: 4 };
      setMap(renderer, map);
      expect(map.wireBelts ?? []).toEqual([]);
      map.wireBelts = [wire];
      map.destruction!.revision++;
      buildWireBelts(renderer, wire);
      return renderer.wireBelts!;
    };
  try {
    const first = battle("one"),
      second = battle("two");
    expect(second).not.toBe(first);
    expect(second.root.parent).toBe(renderer.mapRoot);
    expect(
      vertices(second)
        .flat()
        .some((v) => v !== 0),
    ).toBe(true);
  } finally {
    destroy();
  }
});
