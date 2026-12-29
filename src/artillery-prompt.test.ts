import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { artilleryRules, botCallRules, requestArtillery } from "./artillery";
import { ArtilleryReadyWatch, artilleryPromptRules, artilleryReadiness, dangerBanner, readyBanner, strikeBanner } from "./artillery-prompt";
import { groundHeight, testYard, type MapDefinition } from "./map";

const open: MapDefinition = {
  ...testYard,
  // Not the practice yard, where bots never call the guns.
  id: "prompt-yard" as MapDefinition["id"],
  boxes: [],
  spawn: { blue: { x: -25, z: 0 }, red: { x: 25, z: 0 } },
  scoring: "eliminations",
};
function scene(map = open, humanPlayerIds?: number[], bots = false) {
  const g = new Game(new WorldCollision(map), bots, 5000, 12345, undefined, { map, teamSize: 4, humanPlayerIds });
  Object.assign(g.players[0], { x: -25, z: 0, y: groundHeight(-25, 0, g.map), protectedUntil: 0 });
  return g;
}

describe("artillery prompt", () => {
  it("is ready ten seconds in, busy while a mission fires, then reloading", () => {
    const g = scene(),
      p = g.players[0];
    expect(artilleryReadiness(g, p)).toMatchObject({ offered: true, ready: false, readyIn: 10 });
    g.tick = artilleryRules.initialDelay;
    expect(artilleryReadiness(g, p).ready).toBe(true);
    expect(requestArtillery(g, p, { x: 10, z: 0, area: true })).toBe(true);
    expect(artilleryReadiness(g, p)).toMatchObject({ ready: false, readyIn: 60 });
  });
  it("is not offered where the map has no artillery", () => {
    const g = scene({ ...open, artillery: false });
    g.tick = artilleryRules.initialDelay;
    expect(artilleryReadiness(g, g.players[0])).toMatchObject({ offered: false, ready: false });
  });
  it("raises the ready banner once when the battery reloads, not every frame", () => {
    const g = scene(),
      p = g.players[0],
      watch = new ArtilleryReadyWatch();
    expect(watch.update(g, p, 0)).toBe(false);
    g.tick = artilleryRules.initialDelay;
    expect(watch.update(g, p, 10_000)).toBe(true);
    expect(watch.until).toBe(10_000 + artilleryPromptRules.readyMs);
    expect(watch.update(g, p, 10_016)).toBe(false);
  });
  it("waits for a dead player to deploy, and does not repeat on a quick respawn", () => {
    const g = scene(),
      p = g.players[0],
      watch = new ArtilleryReadyWatch();
    g.tick = artilleryRules.initialDelay;
    p.hp = 0;
    expect(watch.update(g, p, 1000)).toBe(false);
    p.hp = 100;
    expect(watch.update(g, p, 2000)).toBe(true);
    p.hp = 0;
    watch.update(g, p, 5000);
    p.hp = 100;
    expect(watch.update(g, p, 8000)).toBe(false);
    p.hp = 0;
    watch.update(g, p, 40_000);
    p.hp = 100;
    expect(watch.update(g, p, 41_000)).toBe(true);
  });
  it("stays quiet when asked (training teaches it itself)", () => {
    const g = scene(),
      p = g.players[0],
      watch = new ArtilleryReadyWatch();
    g.tick = artilleryRules.initialDelay;
    expect(watch.update(g, p, 0, true)).toBe(false);
  });
  it("waits while he is new to the battle, then stays up longer for him", () => {
    const g = scene(),
      p = g.players[0],
      watch = new ArtilleryReadyWatch();
    g.tick = artilleryRules.initialDelay;
    expect(watch.update(g, p, 1000, true, true)).toBe(false);
    expect(watch.update(g, p, 2000, false, true)).toBe(true);
    expect(watch.until).toBe(2000 + artilleryPromptRules.newcomerMs);
  });
  it("comes back once if the guns are not called, and not after he raised his glasses", () => {
    const g = scene(),
      p = g.players[0],
      { readyMs, remindMs } = artilleryPromptRules;
    g.tick = artilleryRules.initialDelay;
    for (const looked of [false, true]) {
      const watch = new ArtilleryReadyWatch();
      expect(watch.update(g, p, 0)).toBe(true);
      if (looked) watch.answer();
      expect(watch.update(g, p, remindMs)).toBe(false);
      expect(watch.until).toBe(looked ? 0 : remindMs + readyMs);
      watch.update(g, p, remindMs * 3);
      expect(watch.until).toBe(looked ? 0 : remindMs + readyMs);
    }
  });
  it("follows your own mission from the call to the shells landing", () => {
    const g = scene(),
      p = g.players[0];
    g.tick = artilleryRules.initialDelay;
    expect(strikeBanner(g, p)).toBeNull();
    requestArtillery(g, p, { x: 10, z: 0, area: true });
    const called = strikeBanner(g, p)!;
    expect(called.tone).toBe("mission");
    expect(called.title).toMatch(/^SHELLS COMING · /);
    expect(called.detail).toContain(`${artilleryRules.warning / 30}s`);
    g.tick = g.artillery.missions[0].firstImpactAt;
    expect(strikeBanner(g, p)!.title).toMatch(/^SHELLS LANDING ON /);
  });
  it("tells a co-op teammate when the other player calls it, and the player when his side's bots do", () => {
    const solo = scene(open, undefined, true),
      bot = solo.players.find((q) => q.team === "blue" && q.id !== 0)!;
    solo.tick = artilleryRules.initialDelay;
    Object.assign(bot, { x: -25, z: 2, y: groundHeight(-25, 2, solo.map), protectedUntil: 0 });
    solo.tick = solo.artillery.readyAt.blue + botCallRules.idle;
    expect(requestArtillery(solo, bot, { x: 10, z: 0 })).toBe(true);
    expect(strikeBanner(solo, solo.players[0])).toMatchObject({ tone: "ally", title: "YOUR SIDE CALLED ARTILLERY" });
    const firstMate = solo.players.find((q) => q.team === "blue" && q.id !== 0)!.id;
    const g = scene(open, [0, firstMate], true),
      mate = g.players[firstMate];
    g.tick = artilleryRules.initialDelay;
    Object.assign(mate, { x: -25, z: 2, y: groundHeight(-25, 2, g.map), protectedUntil: 0 });
    expect(requestArtillery(g, mate, { x: 10, z: 0, area: true })).toBe(true);
    expect(strikeBanner(g, g.players[0])).toMatchObject({ tone: "ally", title: "TEAMMATE CALLED ARTILLERY" });
  });
  it("names the key", () => {
    expect(readyBanner("Q")).toMatchObject({ key: "Q", detail: "RAISE YOUR GLASSES, AIM, CLICK" });
    expect(readyBanner("N", true)).toMatchObject({ key: "N", detail: "OPEN THE MAP, PICK A SPOT, CLICK" });
  });
  it("tells a man under an enemy strike to get down once its first shell lands, and where it fell", () => {
    const g = scene(open, undefined, true),
      p = g.players[0],
      enemy = g.players.find((q) => q.team === "red")!;
    g.tick = artilleryRules.initialDelay;
    Object.assign(enemy, { x: 25, z: 0, y: groundHeight(25, 0, g.map), protectedUntil: 0 });
    expect(requestArtillery(g, enemy, { x: p.x, z: p.z })).toBe(true);
    // Nobody is told of a strike that has only been called.
    expect(dangerBanner(g, p, "X")).toBeNull();
    const m = g.artillery.missions[0];
    g.tick = m.firstImpactAt;
    p.yaw = 0;
    const first = m.impacts[0];
    expect(dangerBanner(g, p, "X")).toMatchObject({ tone: "danger", title: "SHELLS · GET DOWN", detail: "X TO LIE FLAT, OR RUN" });
    expect(dangerBanner(g, p, "X")!.bearing).toBeCloseTo(Math.atan2(first.x - p.x, p.z - first.z));
    p.prone = true;
    expect(dangerBanner(g, p, "X")!.detail).toBe("STAY FLAT");
    p.x = m.target.x - m.dangerRadius - 1;
    expect(dangerBanner(g, p, "X")).toBeNull();
    // His own side's shells do him no harm.
    p.x = m.target.x;
    m.team = "blue";
    expect(dangerBanner(g, p, "X")).toBeNull();
  });
});
