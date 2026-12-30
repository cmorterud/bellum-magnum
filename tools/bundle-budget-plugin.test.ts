import { describe, expect, it } from "vitest";
import { budgetReport, bundleBudgets, chunkInfos, vendorChunk, workerImports, type ChunkInfo } from "./bundle-budget-plugin";

const chunk = (fileName: string, gzipKb: number, extra: Partial<ChunkInfo> = {}): ChunkInfo => ({
  fileName,
  name: fileName.replace(/-[a-z]\.js$/, ""),
  isEntry: false,
  facadeModuleId: null,
  imports: [],
  dynamicImports: [],
  bytes: gzipKb * 4096,
  gzipBytes: gzipKb * 1024,
  ...extra,
});

describe("bundle budget", () => {
  const chunks = [
    chunk("boot-a.js", 4, { isEntry: true, facadeModuleId: "/repo/index.html", imports: ["traits-b.js"], dynamicImports: ["main-c.js"] }),
    chunk("traits-b.js", 1),
    chunk("main-c.js", 700, {
      facadeModuleId: "/repo/src/main.ts",
      imports: ["playcanvas-d.js", "physics-engine-e.js", "traits-b.js"],
      dynamicImports: ["training-f.js", "client-h.js"],
    }),
    chunk("playcanvas-d.js", 540),
    chunk("physics-engine-e.js", 420),
    chunk("training-f.js", 10),
    chunk("armory-g.js", 50, { isEntry: true, facadeModuleId: "/repo/armory/index.html" }),
    chunk("client-h.js", 2, { facadeModuleId: "/repo/src/sim-worker/client.ts", workers: ["worker-i.js"] }),
    chunk("worker-i.js", 230, { dynamicImports: ["village-j.js"] }),
    chunk("village-j.js", 7),
  ];
  const roomy = { bootKb: 10, battleKb: 2000, laterKb: 20 };

  it("counts the website, a battle with its workers, and what is fetched later", () => {
    const r = budgetReport(chunks, "/repo/index.html", roomy);
    expect(r.bootKb).toBe(5);
    expect(r.battleKb).toBe(1897);
    expect(r.ownCodeKb).toBe(937);
    expect(r.laterKb).toBe(17);
    expect(r.over).toEqual([]);
    expect(r.chunks.map((c) => c.file)).not.toContain("armory-g.js");
    expect(r.chunks.filter((c) => c.later).map((c) => c.file)).toEqual(["training-f.js", "village-j.js"]);
  });

  it("counts the physics engine's WebAssembly with the battle that names it, but not as the game's own code", () => {
    const wasm = new Uint8Array(50_000).map((_, i) => (i * 7919) >> 3);
    const infos = chunkInfos({
      a: { type: "chunk", fileName: "assets/boot-a.js", isEntry: true, facadeModuleId: "/repo/index.html", code: "boot" },
      m: { type: "chunk", fileName: "assets/main-c.js", facadeModuleId: "/repo/src/main.ts", code: 'load("/assets/ammo.wasm-x.wasm")' },
      w: { type: "asset", fileName: "assets/ammo.wasm-x.wasm", name: "ammo.wasm.wasm", source: wasm },
    });
    const r = budgetReport(infos, "/repo/index.html", roomy, ["src/main.ts"]);
    const engine = r.chunks.find((c) => c.file.endsWith(".wasm"))!;
    expect(engine.kb).toBe(48.8);
    expect(r.battleKb).toBeGreaterThanOrEqual(engine.gzipKb);
    expect(r.ownCodeKb).toBeLessThan(1);
  });

  it("limits each download by the wait it is", () => {
    expect(bundleBudgets).toEqual({ bootKb: 195, battleKb: 3052, laterKb: 1221 });
  });

  it("names what went over", () => {
    const r = budgetReport(chunks, "/repo/index.html", { ...roomy, bootKb: 4, battleKb: 1000 });
    expect(r.over).toHaveLength(2);
    expect(r.over[0]).toMatch(/website/);
  });

  it("notices when a battle's module is no longer a chunk of its own", () => {
    expect(() => budgetReport(chunks, "/repo/index.html", roomy, ["src/gone.ts"])).toThrow(/src\/gone\.ts/);
  });

  it("reads a built worker's imports", () => {
    expect(workerImports("assets/w-a.js", 'import{a as b}from"./x-1.js";import"./y-2.js";const c=()=>import("./z-3.js");')).toEqual({
      imports: ["assets/x-1.js", "assets/y-2.js"],
      dynamicImports: ["assets/z-3.js"],
    });
  });

  it("keeps the vendors and Vite's helper in chunks of their own", () => {
    expect(vendorChunk("/repo/node_modules/playcanvas/build/playcanvas/src/x.js")).toBe("playcanvas");
    expect(vendorChunk("/repo/node_modules/ammojs-typed/ammo/ammo.wasm.js")).toBe("physics-engine");
    expect(vendorChunk("\0vite/preload-helper.js")).toBe("preload-helper");
    expect(vendorChunk("/repo/src/main.ts")).toBeUndefined();
  });
});
