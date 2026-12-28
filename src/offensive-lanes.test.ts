import { lullRules } from "./lull";
import { describe, expect, it, vi } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { dominationRules } from "./domination";
import { groundHeight } from "./map";
import { flagStatus, flagsTaken, laneBonus, laneDeploy, laneSpawn, objectiveOpen } from "./offensive";
import { laneRules } from "./offensive-lanes";
import { battleReason } from "./battle-reason";
import { OffensiveNotices, offensiveBrief, offensiveStrip, offensiveSummary } from "./offensive-hud";
import { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { spawnDistance } from "./spawn-front";
import { springOffensiveMap as map } from "./spring-offensive-map";

vi.setConfig({ testTimeout: 120000 });

const plan = map.offensive!;
// A still match: nobody moves or fires unless a test puts them somewhere.
function still(humanPlayerIds: number[] = []) {
  const g = new Game(new WorldCollision(map), true, 3600, 1918, undefined, {
    map,
    humanPlayerIds,
    ambientArtillery: false,
    tanks: false,
    teamSize: 6,
    zeroHour: false,
    // Flags fall back to back here, faster than the scenes between them (phase-scenes.test.ts) would let them.
    scenes: false,
  });
  g.commandOverride = () => idle();
  return g;
}
const index = (id: string) => map.sectors.findIndex((s) => s.id === id);
const status = (g: Game, ids: string) => [...ids].map((id) => flagStatus(g, index(id)));
const side = (g: Game, team: "blue" | "red") => g.players.filter((p) => p.team === team);
function stand(g: Game, men: Soldier[], id: string) {
  const s = g.sectors[index(id)];
  men.forEach((p, i) => {
    Object.assign(p, { x: s.x + (i % 3) * 0.6 - 0.6, z: s.z, vx: 0, vz: 0, hp: 100, downed: undefined });
    p.y = groundHeight(p.x, p.z, g.map);
  });
}
// Out of every ring and out of sight of each other.
function away(g: Game, team: "blue" | "red") {
  side(g, team).forEach((p, i) => {
    Object.assign(p, { x: team === "blue" ? -138 : 138, z: 70 + i * 2, vx: 0, vz: 0 });
    p.y = groundHeight(p.x, p.z, g.map);
  });
}
type Told = Extract<Game["events"][number], { type: "offensive" }>;
function hold(g: Game, team: "blue" | "red", id: string, ticks = dominationRules.captureTicks * 2 + 10) {
  const told: Told[] = [];
  const other = team === "blue" ? "red" : "blue";
  for (let i = 0; i < ticks && g.phase === "playing"; i++) {
    away(g, other);
    stand(g, side(g, team), id);
    g.step(idle());
    for (const e of g.events) if (e.type === "offensive") told.push(e);
    if (told.length) break;
  }
  return told;
}
function wait(g: Game, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    away(g, "blue");
    away(g, "red");
    g.step(idle());
  }
}

describe("lanes", () => {
  it("opens the front flag of every lane and nothing behind it", () => {
    const g = still();
    expect(status(g, "GHI")).toEqual(["open", "open", "open"]);
    expect(status(g, "DEFABC")).toEqual(Array(6).fill("locked"));
    expect(plan.lanes!.flatMap((l) => l.flags).sort()).toEqual(map.sectors.map((s) => s.id).sort());
  });

  it("opens the next flag of a lane alone when its front flag falls, and pays once for it", () => {
    const g = still();
    const before = { deadline: g.offensive!.deadline, men: g.reinforcements.remaining.red };
    const [told] = hold(g, "red", "G");
    const bonus = laneBonus(plan, 9);
    expect(told).toMatchObject({ phase: "taken", flags: ["G"], taken: 1, lane: { name: "North", opens: "D" } });
    // The quiet that follows is off the clock.
    expect(g.offensive!.deadline).toBe(before.deadline + bonus.seconds * 30 + lullRules.ticks);
    expect(g.reinforcements.remaining.red).toBe(before.men + Math.round(6 * bonus.perSoldier));
    expect(status(g, "DEFABC")).toEqual(["open", ...Array(5).fill("locked")]);
    expect(status(g, "GHI")).toEqual(["open", "open", "open"]);

    // Won back: the flag behind it closes, and falling again pays nothing.
    const [back] = hold(g, "blue", "G");
    expect(back).toMatchObject({ phase: "retaken", flag: "G", lane: "North" });
    expect(status(g, "GD")).toEqual(["open", "locked"]);
    expect(flagsTaken(g.offensive!)).toBe(0);
    const deadline = g.offensive!.deadline;
    expect(hold(g, "red", "G")[0]).toMatchObject({ phase: "taken", added: { seconds: 0, reinforcements: 0 } });
    expect(g.offensive!.deadline).toBe(deadline);
  });

  it("locks a fallen flag after the counterattack window, and only then moves the spawns", () => {
    const g = still();
    hold(g, "red", "G");
    const lane = g.offensive!.lanes![0];
    expect(laneSpawn(g, "red", lane).x).toBe(plan.phases[0].spawn!.red!.x);
    wait(g, laneRules.counterattackTicks + 1);
    expect(flagStatus(g, index("G"))).toBe("taken");
    expect(laneSpawn(g, "red", lane)).toEqual({ x: plan.phases[1].spawn!.red!.x, z: map.sectors[index("D")].z });
    expect(laneSpawn(g, "blue", lane).x).toBe(plan.phases[1].spawn!.blue!.x);
    // The guns stay off every lane's spawn, the new one included.
    expect(spawnDistance(g, "red", laneSpawn(g, "red", lane))).toBe(0);
    // An enemy on the spawn sends the side a step back.
    const p = side(g, "blue")[0],
      at = laneSpawn(g, "red", lane);
    Object.assign(p, at);
    expect(laneSpawn(g, "red", lane).x).toBe(plan.phases[0].spawn!.red!.x);
  });

  it("brings the defence back along its whole line once one lane is left, the attack behind its front", () => {
    const g = still();
    wait(g, 2);
    const o = g.offensive!,
      last = o.lanes![2],
      z = map.sectors[index("C")].z;
    for (const l of o.lanes!) l.at = l === last ? l.flags.length - 1 : l.flags.length;
    away(g, "blue");
    away(g, "red");
    const back = (team: "blue" | "red") =>
      side(g, team).map((p) => {
        p.objective = index("C");
        g.respawn(p);
        return Math.abs(p.z - z) < laneRules.spawnHalf + 8;
      });
    expect(back("red").every(Boolean)).toBe(true);
    const blue = back("blue");
    expect(blue).toContain(true);
    expect(blue).toContain(false);
    // The guns stay off all of that line.
    away(g, "red");
    for (const l of o.lanes!) expect(spawnDistance(g, "blue", laneSpawn(g, "blue", l))).toBe(0);
  });

  it("brings a player back in the lane he picked and a bot back in his squad's", () => {
    const g = still([0]);
    wait(g, 2);
    const p = g.players[0],
      bot = side(g, "blue")[1];
    p.deployAt = laneDeploy(2);
    bot.objective = index("G");
    g.respawn(p);
    g.respawn(bot);
    expect(Math.abs(p.z - map.sectors[index("I")].z)).toBeLessThan(laneRules.spawnHalf + 8);
    expect(Math.abs(bot.z - map.sectors[index("G")].z)).toBeLessThan(laneRules.spawnHalf + 8);
  });

  it("is won only when every lane is through", () => {
    const g = still();
    for (const id of "GDAHEBIF") hold(g, "red", id);
    expect(g.phase).toBe("playing");
    expect(flagsTaken(g.offensive!)).toBe(8);
    expect(offensiveSummary(g)).toContain("took 8 of 9 flags");
    hold(g, "red", "C");
    expect(g.winner).toBe("red");
    expect(battleReason(g)).toContain("took every flag");
    expect(g.sectors.every((_, i) => !objectiveOpen(g, i))).toBe(true);
  });

  it("tells the player about lanes, not phases", () => {
    const g = still();
    expect(offensiveStrip(g)).toContain("0 OF 9 FLAGS TAKEN");
    expect([...offensiveStrip(g).matchAll(/title="([A-I])/g)].map((m) => m[1]).join("")).toBe("GDAHEBIFC");
    expect(offensiveBrief(map).join(" ")).toMatch(/in 3 lanes.*Each flag you take opens the next one in its lane/);
    const notices = new OffensiveNotices();
    notices.event(g, hold(g, "red", "G")[0], 0);
    expect(notices.text(0)).toBe(
      g.players[0].team === "red"
        ? "CHALK QUARRY TAKEN · ON TO BRICKWORKS · +01:30"
        : "CHALK QUARRY LOST · TAKE IT BACK OR DEFEND BRICKWORKS",
    );
  });
});
