import { describe, expect, it } from "vitest";
import { dist, industrialMap, playArea } from "./map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import type { Soldier } from "./sim-types";
import { idle } from "./command";
import { standInKinds, standInPlayers, standInRules, type StandInKind } from "./stand-in-players";

// The stand-in takes the player's seat; every other soldier stands idle, so
// only the habit is on show.
function seat(kind: StandInKind, teamSize = 2) {
  const g = new Game(new WorldCollision(industrialMap), true, 6000, 12345, undefined, {
    map: industrialMap,
    teamSize,
    humanPlayerIds: [0],
    ambientArtillery: false,
  });
  g.artillery.enabled = false;
  g.commandOverride = (_g, p) => ({ ...idle(), yaw: p.yaw, pitch: p.pitch });
  const drive = standInPlayers(new Map([[0, kind]]));
  const p = g.players[0];
  return { g, p, tick: () => g.step(drive(g, p) ?? idle()) };
}
const nearestFlag = (g: Game, p: Soldier) => Math.min(...g.sectors.map((s) => dist(p, s)));

describe("stand-in players", () => {
  it("leaves every soldier who is not a stand-in to the bots", () => {
    const { g } = seat("rusher");
    expect(standInPlayers(new Map([[0, "rusher"]]))(g, g.players[1])).toBeUndefined();
  });

  it("the rusher runs straight onto the nearest flag", () => {
    const { g, p, tick } = seat("rusher");
    const from = nearestFlag(g, p);
    expect(from).toBeGreaterThan(20);
    for (let i = 0; i < 600 && nearestFlag(g, p) > 2.5; i++) tick();
    expect(nearestFlag(g, p)).toBeLessThanOrEqual(2.5);
  });

  it("the camper settles on one spot, crouches and stays there", () => {
    const { g, p, tick } = seat("camper");
    for (let i = 0; i < 900; i++) tick();
    const at = { x: p.x, z: p.z };
    expect(nearestFlag(g, p)).toBeLessThanOrEqual(3);
    expect(p.crouched).toBe(true);
    for (let i = 0; i < 300; i++) tick();
    expect(dist(p, at)).toBeLessThan(0.5);
  });

  it("the flanker swings wide of the straight line before closing on the flag", () => {
    const { g, p, tick } = seat("flanker");
    const start = { x: p.x, z: p.z };
    const flag = g.sectors.reduce((a, b) => (dist(start, b) < dist(start, a) ? b : a));
    // Furthest he strays from the straight line between his start and the flag.
    const line = dist(start, flag);
    let wide = 0;
    for (let i = 0; i < 1500 && dist(p, flag) > 2.5; i++) {
      tick();
      wide = Math.max(wide, Math.abs((flag.x - start.x) * (start.z - p.z) - (start.x - p.x) * (flag.z - start.z)) / line);
    }
    expect(wide).toBeGreaterThan(playArea(industrialMap).depth * 0.1);
    expect(dist(p, flag)).toBeLessThanOrEqual(2.5);
  });

  it("the marksman lies down well short of the flag", () => {
    const { g, p, tick } = seat("marksman");
    for (let i = 0; i < 900; i++) tick();
    expect(p.prone).toBe(true);
    expect(nearestFlag(g, p)).toBeGreaterThan(standInRules.marksmanStandoff - 8);
  });

  it("holds fire for its reaction time, then hits a man standing in plain view", () => {
    const { g, p, tick } = seat("camper");
    const foe = g.players.find((q) => q.team !== p.team)!;
    // Face to face on open ground, 20 m apart, away from the buildings.
    Object.assign(p, { x: -40, z: 30, yaw: Math.PI / 2 });
    Object.assign(foe, { x: -20, z: 30 });
    const hp = foe.hp;
    let firstShot = -1,
      sawAt = -1;
    for (let i = 0; i < 300 && foe.hp > 0; i++) {
      Object.assign(foe, { x: -20, z: 30 });
      tick();
      if (sawAt < 0 && p.command.aim) sawAt = i;
      if (firstShot < 0 && p.command.fire) firstShot = i;
    }
    expect(sawAt).toBeGreaterThanOrEqual(0);
    expect(firstShot - sawAt).toBeGreaterThanOrEqual(standInRules.reactionTicks);
    expect(foe.hp).toBeLessThan(hp);
  });

  it("plays the same way every time", () => {
    for (const kind of standInKinds) {
      const run = () => {
        const { p, tick } = seat(kind, 6);
        for (let i = 0; i < 400; i++) tick();
        return [p.x, p.z, p.yaw, p.hp, p.kills];
      };
      expect(run()).toEqual(run());
    }
  });
});
