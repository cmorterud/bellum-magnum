import { expect, it } from "vitest";
import { Game, TestCollision, senses, difficultyProfiles } from "./simulation";
import { villageMap } from "./village-map";
import { canNotice } from "./awareness";

const scene = (difficulty: "recruit" | "regular" | "veteran", brain?: "legacy") => {
  const map = brain ? { ...villageMap, botBrain: undefined } : villageMap;
  return new Game(new TestCollision(map), true, 1800, 7, { difficulty }, { map, humanPlayerIds: [], ambientArtillery: false });
};

it("a hive side's level sets its senses and fieldcraft; legacy bots keep the old fixed values", () => {
  for (const level of ["recruit", "regular", "veteran"] as const) {
    const g = scene(level), p = g.players.find((q) => q.team === "blue")!;
    const s = senses(g, p), want = difficultyProfiles[level];
    expect([s.sight, s.view, s.shotNotice, s.coverSense]).toEqual([want.sight, want.view, want.shotNotice, want.coverSense]);
    const old = scene(level, "legacy"), q = old.players.find((r) => r.team === "blue")!;
    expect(old.settingsOf("blue").brain).toBe("legacy");
    expect(senses(old, q)).toEqual({ sight: 1, view: 1.1, shotNotice: 40, coverSense: 1 });
  }
  expect(difficultyProfiles.recruit.view).toBeLessThan(difficultyProfiles.veteran.view);
}, 30000);

it("a veteran notices a man off to his side that a recruit misses", () => {
  const seen = (level: "recruit" | "veteran") => {
    const g = scene(level), p = g.players.find((q) => q.team === "blue")!, q = g.players.find((r) => r.team === "red")!;
    p.yaw = 0;
    // 1.2 rad off his facing, 20 m away, not firing.
    q.x = p.x + Math.sin(1.2) * 20; q.z = p.z - Math.cos(1.2) * 20; q.lastShotAt = -1000;
    return canNotice(g, p, q);
  };
  expect(seen("veteran")).toBe(true);
  expect(seen("recruit")).toBe(false);
});
