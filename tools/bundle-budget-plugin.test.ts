import { describe, expect, it } from "vitest";
import { budgetReport, vendorChunk, type ChunkInfo } from "./bundle-budget-plugin";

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
    chunk("main-c.js", 700, { imports: ["playcanvas-d.js", "physics-engine-e.js", "traits-b.js"], dynamicImports: ["late-f.js"] }),
    chunk("playcanvas-d.js", 540),
    chunk("physics-engine-e.js", 420),
    chunk("late-f.js", 10),
    chunk("armory-g.js", 50, { isEntry: true, facadeModuleId: "/repo/armory/index.html" }),
  ];

  it("counts the landing boot, the whole game and the game's own code", () => {
    const r = budgetReport(chunks, "/repo/index.html", { bootKb: 10, gameKb: 2000, ownCodeKb: 800 });
    expect(r.bootKb).toBe(5);
    expect(r.gameKb).toBe(1675);
    expect(r.ownCodeKb).toBe(715);
    expect(r.over).toEqual([]);
    expect(r.chunks.map((c) => c.file)).not.toContain("armory-g.js");
  });

  it("names what went over", () => {
    const r = budgetReport(chunks, "/repo/index.html", { bootKb: 4, gameKb: 1000, ownCodeKb: 800 });
    expect(r.over).toHaveLength(2);
    expect(r.over[0]).toMatch(/landing boot/);
  });

  it("keeps the vendors and Vite's helper in chunks of their own", () => {
    expect(vendorChunk("/repo/node_modules/playcanvas/build/playcanvas/src/x.js")).toBe("playcanvas");
    expect(vendorChunk("/repo/node_modules/sync-ammo/dist/ammo.module.js")).toBe("physics-engine");
    expect(vendorChunk("\0vite/preload-helper.js")).toBe("preload-helper");
    expect(vendorChunk("/repo/src/main.ts")).toBeUndefined();
  });
});
