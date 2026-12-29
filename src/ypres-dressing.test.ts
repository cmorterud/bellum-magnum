import { describe, expect, it } from "vitest";
import { duckboardTracks, floatingAt, floatingDebris, pillboxScars, trackSurface, worldTrackBoxes } from "./ypres-dressing";
import { trenchMap } from "./ypres-map";
import { verdunMap } from "./verdun-map";
import { dist, groundHeight } from "./map";
import { rainPonds, rainAtlasPixels } from "./weather";

describe("Ypres dressing (polish E4)", () => {
  it("lays duckboard tracks over the open ground of Ypres only", () => {
    const tracks = duckboardTracks(trenchMap);
    expect(tracks.length).toBeGreaterThan(60);
    // Verdun's corduroy roads share the mesh: logs only, no slats.
    expect(duckboardTracks(verdunMap).every((t) => t.boxes.every((b) => b.h === 0.14))).toBe(true);
    const top = trenchMap.terrain!.bankHeight!;
    for (const s of tracks) {
      // Never down in a trench, on a flag or at a spawn.
      expect(groundHeight(s.x, s.z, trenchMap)).toBeGreaterThan(top - 0.8);
      expect(trenchMap.sectors.every((f) => dist(f, s) >= 5)).toBe(true);
      expect(Object.values(trenchMap.spawn).every((p) => dist(p, s) >= 8)).toBe(true);
      for (const b of worldTrackBoxes(s)) expect(Math.abs(b.y - groundHeight(b.x, b.z, trenchMap))).toBeLessThan(0.6);
    }
    // Both no man's land and the rear areas get track.
    expect(tracks.some((s) => Math.abs(s.x) < 15)).toBe(true);
    expect(tracks.some((s) => s.x < -48) && tracks.some((s) => s.x > 48)).toBe(true);
  });
  it("lets rain splash on the slats", () => {
    const tracks = duckboardTracks(trenchMap),
      top = trackSurface(tracks);
    // About one length in six has sunk into the mud.
    const proud = tracks.filter((s) => (top(s.x, s.z) ?? 0) > groundHeight(s.x, s.z, trenchMap));
    expect(proud.length).toBeGreaterThan(tracks.length * 0.75);
    expect(top(0, -70)).toBeUndefined();
  });
  it("scars pillbox concrete within the piece and more once damaged", () => {
    // The broken ones of the ruins; a closed pillbox (src/pillbox.ts) is clean until it is hit.
    const wall = trenchMap.boxes.find((q) => q.founded && !q.supports)!;
    expect(pillboxScars(wall, wall.h, 0)).toEqual([]);
    expect(pillboxScars(wall, wall.h, 1).length).toBeGreaterThan(0);
    for (const b of trenchMap.boxes.filter((q) => q.landmark === "D").map((q) => ({ ...q, founded: undefined }))) {
      const fresh = pillboxScars(b, b.h, 0),
        hit = pillboxScars(b, b.h, 1);
      expect(fresh.length).toBeGreaterThan(5);
      expect(hit.length).toBeGreaterThan(fresh.length);
      for (const p of fresh) {
        expect(Math.abs(p.at[0])).toBeLessThan(b.w / 2 + 0.5);
        expect(Math.abs(p.at[2])).toBeLessThan(b.d / 2 + 0.5);
      }
    }
  });
  it("floats wreckage inside the drowned shell holes as they fill", () => {
    const ponds = rainPonds(trenchMap),
      pieces = floatingDebris(trenchMap);
    expect(pieces.length).toBeGreaterThanOrEqual(ponds.length * 2);
    expect(floatingDebris(verdunMap)).toEqual([]);
    for (const piece of pieces) {
      const pond = ponds[piece.pond];
      for (const flood of [0.2, 1]) {
        const level = pond.low + (pond.high - pond.low) * flood,
          at = floatingAt(piece, pond, level, 37);
        expect(Math.hypot(at.x - pond.x, at.z - pond.z)).toBeLessThan(pond.radius);
        expect(Math.abs(at.y - level)).toBeLessThan(0.05);
      }
    }
  });
  it("draws ripple rings from a third atlas cell", () => {
    const pixels = rainAtlasPixels(16),
      width = 48,
      alpha = (x: number, y: number) => pixels[(y * width + x) * 4 + 3];
    expect(pixels.length).toBe(48 * 16 * 4);
    // Ring: bright near the rim, clear in the middle.
    expect(alpha(32 + 8, 8)).toBeLessThan(40);
    expect(alpha(32 + 1, 8)).toBeGreaterThan(alpha(32 + 8, 8));
  });
});
