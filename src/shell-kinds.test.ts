import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryRules, requestArtillery } from "./artillery";
import { groundHeight, testYard, type MapDefinition } from "./map";
import { smokeShellRules } from "./shell-kinds";
import { mapCalls } from "./artillery-map";
import { trenchMap } from "./trench-map";

// Smoke shells (src/shell-kinds.ts).
const open: MapDefinition = {
  ...testYard,
  width: 320,
  boxes: [],
  spawn: { blue: { x: -120, z: 0 }, red: { x: 120, z: 0 } },
  scoring: "eliminations",
};
function scene() {
  const g = new Game(new WorldCollision(open), true, 5000, 777, undefined, { map: open, teamSize: 8 });
  g.bots = false;
  g.humanPlayerIds.length = 0;
  for (const [i, p] of g.players.entries()) Object.assign(p, { x: 150, z: -60 + i * 3, y: groundHeight(150, -60 + i * 3, g.map) });
  const caller = g.players.find((p) => p.team === "blue")!;
  Object.assign(caller, { x: -60, z: 0, y: groundHeight(-60, 0, g.map), protectedUntil: 0 });
  g.artillery.readyAt.red = 1e9;
  g.tick = artilleryRules.initialDelay;
  return { g, caller };
}
function fly(g: Game, ticks = artilleryRules.warning + artilleryRules.barrageDuration + 60) {
  const events: Game["events"] = [];
  for (let i = 0; i < ticks; i++) {
    g.step(idle());
    events.push(...g.events);
  }
  return events;
}

describe("smoke shells", () => {
  it("lay a long screen of clouds and hurt no one", () => {
    const { g, caller } = scene();
    const victim = g.players.find((p) => p.team === "red")!;
    Object.assign(victim, { x: -6, z: 0, y: groundHeight(-6, 0, g.map), protectedUntil: 0 });
    // Nobody else is left to put a bullet in him.
    for (const p of g.players) if (p !== victim && p !== caller) Object.assign(p, { hp: 0, respawnAt: Infinity });
    victim.ammo = victim.reserve = caller.ammo = caller.reserve = 0;
    expect(requestArtillery(g, caller, { x: -6, z: 0, shell: "smoke" })).toBe(true);
    const events = fly(g);
    expect(g.smokeClouds).toHaveLength(artilleryRules.shellCount);
    for (const c of g.smokeClouds) expect(c.expiresAt - c.bornAt).toBe(smokeShellRules.lifetime);
    expect(events.filter((e) => e.type === "smokeShellImpact")).toHaveLength(artilleryRules.shellCount);
    expect(events.some((e) => e.type === "artilleryImpact" || e.type === "destruction")).toBe(false);
    expect(victim.hp).toBe(100);
  });
  it("are offered on the map and the glasses on every artillery map", () => {
    expect(mapCalls(open).slice(0, 2)).toEqual(["shell", "smoke"]);
    expect(mapCalls({ ...trenchMap, night: { sight: 40 } })).toEqual(["shell", "smoke", "gas", "flare"]);
  });
});
