import { describe, expect, it } from "vitest";
import { barricadeAt, barricadeRules, barricadeSpots, buildTrouble, stands, wantedBarricades } from "./barricades";
import { grenadeExplosionProfile } from "./destruction";
import { idle } from "./command";
import { WorldCollision } from "./collision-world";
import { fortLevels } from "./fort-plan";
import { fortLamps, fortSight, lampRules } from "./fort-lamps";
import { fortVauxMap } from "./fort-vaux-map";
import { sightLimit } from "./night";
import { dominationMap } from "./offensive";
import { Game } from "./simulation";
import { trenchMap } from "./trench-map";

const { cistern: low, gallery, roof } = fortLevels;
const match = (map = fortVauxMap) => new Game(new WorldCollision(map), false, 9000, 7, undefined, { map, humanPlayerIds: [0] });

describe("the lamps of Fort Vaux", () => {
  const seen = (x: number, z: number, y: number, out: number[] = [], lastShotAt?: number) =>
    fortSight(fortVauxMap, out, { x, z, y, lastShotAt }, 100);
  it("show a man by lamplight or daylight, and hide him in the dark", () => {
    const lamp = fortLamps[2];
    expect(seen(lamp.x, lamp.z, gallery)).toBe(Infinity);
    expect(seen(lamp.x, lamp.z, gallery, [2])).toBe(lampRules.dark);
    expect(seen(0, 0, low)).toBe(lampRules.cistern);
    expect(seen(0, 0, low, [], 90)).toBe(lampRules.fired);
    expect(seen(0, 0, roof)).toBe(Infinity);
    expect(seen(0, 19, gallery)).toBe(Infinity);
    // The rule the bots and the marks over men's heads both ask.
    const g = match();
    expect(sightLimit(g, { ...g.players[1], x: 0, z: 0, y: low })).toBe(lampRules.cistern);
  });
  it("go out for good when a round or a blast reaches them", () => {
    const g = match(),
      lamp = fortLamps[0];
    g.explode({ x: lamp.x + 1.5, y: gallery + 0.1, z: lamp.z }, -1, null, grenadeExplosionProfile);
    expect(g.lampsOut).toContain(0);
    expect(g.events.filter((e) => e.type === "lampOut")).toHaveLength(1);
    expect(g.lampsOut).not.toContain(1);
    expect(match(trenchMap).lampsOut).toBeUndefined();
  });
});

describe("the sandbag walls of Fort Vaux", () => {
  const spot = (id: string) => barricadeSpots.find((s) => s.id === id)!;
  const steps = (g: Game, n: number, interact = false) => {
    for (let i = 0; i < n; i++) g.step({ ...idle(), interact });
  };
  it("stand ready when an attack opens, and one way to each flag stays open", () => {
    const g = match();
    steps(g, 10);
    expect(barricadeSpots.filter((s) => stands(g, s)).map((s) => s.id)).toEqual(barricadeSpots.filter((s) => s.ready).map((s) => s.id));
    for (const flag of ["C", "D", "E"]) {
      const group = barricadeSpots.filter((s) => s.flag === flag);
      expect(group.filter((s) => s.ready).length).toBeLessThanOrEqual(barricadeRules.most[flag]);
      expect(barricadeRules.most[flag]).toBeLessThan(group.length);
    }
    // Two of the three round the Barracks are up: the third may not be shut too.
    expect(buildTrouble(g, "blue", spot("c-yard"))).toBe("Leave one way open");
    expect(buildTrouble(g, "red", spot("e-west"))).toBe("Not yours to build");
    // Bots shut nothing before its flag is being fought for.
    expect(wantedBarricades(g, "blue")).toEqual([]);
  });
  it("go up under a man's hands, stop a man and a bullet but for the slit, and come down to a grenade", () => {
    const g = match(dominationMap(fortVauxMap)),
      s = spot("c-middle"),
      p = g.localPlayer;
    for (const q of g.players) if (q !== p) Object.assign(q, { x: q.team === "blue" ? -50 : 50, z: 0 });
    Object.assign(p, { x: s.x - 1.3, z: s.z, y: s.y });
    expect(barricadeAt(g, p)).toMatchObject({ work: "build" });
    steps(g, barricadeRules.build * 30 - 5, true);
    expect(stands(g, s)).toBe(false);
    expect(p.bagging).toBeGreaterThan(100);
    steps(g, 10, true);
    expect(stands(g, s)).toBe(true);
    const past = (y: number) => g.collision.ray({ x: s.x - 2, y: s.y + y, z: s.z }, { x: s.x + 2, y: s.y + y, z: s.z });
    expect(past(0.8)).toBeLessThan(1);
    expect(past(1.8)).toBeLessThan(1);
    expect(past(1.4)).toBe(1);
    g.explode({ x: s.x + 0.6, y: s.y + 0.4, z: s.z }, -1, null, grenadeExplosionProfile);
    steps(g, 6);
    expect(stands(g, s)).toBe(false);
    expect(past(0.8)).toBe(1);
    expect(buildTrouble(g, "blue", s)).toBe("Too soon");
  });
});
