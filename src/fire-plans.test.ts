import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryRules, artilleryTargetReason } from "./artillery";
import { groundHeight, industrialMap, type MapDefinition } from "./map";
import { botSosCall, firePlanReason, firePlanRules, liftBotCommand, planBand, requestFirePlan, sosFrame } from "./fire-plans";
import { planShells, upcomingPlanShells } from "./fire-plan-shells";
import { trenchMap } from "./trench-map";
import type { Event } from "./sim-types";

const open: MapDefinition = {
  ...industrialMap,
  width: 320,
  boxes: [],
  spawn: { blue: { x: -120, z: 0 }, red: { x: 120, z: 0 } },
  scoring: "eliminations",
};
function scene(map = open, seed = 12345) {
  const g = new Game(new WorldCollision(map), false, 5000, seed, undefined, { map });
  g.artillery.readyAt.red = 1e9;
  g.tick = artilleryRules.initialDelay;
  return g;
}
const stand = (g: Game, x: number, z: number) => Object.assign(g.players[0], { x, z, y: groundHeight(x, z, g.map), protectedUntil: 0 });
function run(g: Game, ticks: number) {
  const events: Event[] = [];
  for (let i = 0; i < ticks; i++) {
    g.step(idle());
    events.push(...g.events);
  }
  return events;
}

describe("fire plans", () => {
  it("SOS: a box of shells on no man's land in front of the caller's line for 20 s, spending the charge", () => {
    const g = scene(trenchMap),
      front = trenchMap.terrain!.trenchLines!.filter((l) => l.team === "blue" && l.role === "front").flatMap((l) => l.sections);
    const frontX = front.reduce((t, q) => t + q.x * q.length, 0) / front.reduce((t, q) => t + q.length, 0);
    // Standing back in a rear trench, the box still goes down in front of the front line.
    stand(g, frontX - 20, 0);
    expect(firePlanReason(g, g.players[0], "sos")).toBeNull();
    g.step({ ...idle(), artillery: { x: 0, z: 0, plan: "sos" } });
    const plan = g.artillery.plans![0];
    expect(plan).toMatchObject({ kind: "sos", team: "blue" });
    expect(g.artillery.readyAt.blue).toBe(plan.calledAt + artilleryRules.cooldown);
    expect(g.events.find((e) => e.type === "firePlan")).toMatchObject({ phase: "call", kind: "sos" });
    // One strike in the air: no fire mission while it fires.
    expect(artilleryTargetReason(g, g.players[0], { x: frontX + 40, z: 0, area: true })).toMatch(/reloading|already active/);
    const events = run(g, artilleryRules.warning + firePlanRules.sos.seconds * 30 + 60);
    const impacts = events.filter(
      (e): e is Extract<Event, { type: "artilleryImpact" }> => e.type === "artilleryImpact" && e.mission === plan.id,
    );
    expect(impacts.length).toBeGreaterThan(planShells(plan) * 0.6);
    for (const i of impacts) {
      expect(i.at.x).toBeGreaterThan(frontX + firePlanRules.sos.ahead - 2);
      expect(i.at.x).toBeLessThan(frontX + firePlanRules.sos.ahead + firePlanRules.sos.depth + 2);
      expect(Math.abs(i.at.z)).toBeLessThanOrEqual(firePlanRules.sos.half + 1);
    }
    // The first shell lands a fire mission's warning after the light.
    expect(impacts[0].tick - plan.calledAt).toBeGreaterThanOrEqual(artilleryRules.warning - 1);
    expect(g.artillery.plans).toHaveLength(0);
    expect(events.some((e) => e.type === "firePlan" && e.phase === "end")).toBe(true);
  });

  it("lifting barrage: walks 8 m toward the enemy every 5 s from the line picked; bots in its lane keep behind it", () => {
    const g = scene();
    stand(g, -90, 0);
    expect(firePlanReason(g, g.players[0], "lift", { x: 0, z: 0 })).toMatch(/within/);
    expect(requestFirePlan(g, g.players[0], "lift", { x: -40, z: 0 })).toBe(true);
    const plan = g.artillery.plans![0];
    expect(plan.dir.x).toBeCloseTo(1);
    const first = planBand(plan, plan.start),
      later = planBand(plan, plan.start + 2 * firePlanRules.lift.liftTicks);
    expect(later.near - first.near).toBe(2 * firePlanRules.lift.liftMetres);
    // Its shells in order walk east.
    const xs = plan.targets.filter((t) => t).map((t) => t!.x);
    expect(xs.slice(-5).reduce((a, b) => a + b) / 5).toBeGreaterThan(xs.slice(0, 5).reduce((a, b) => a + b) / 5 + 30);
    // The batteries see the shells before they launch.
    g.tick = plan.start - 60;
    expect(upcomingPlanShells(g, 120).length).toBeGreaterThan(0);
    // A blue bot in its lane, close behind the band, is held back.
    g.tick = plan.start + firePlanRules.lift.liftTicks;
    const bot = { ...g.players[0], id: 99 };
    const near = plan.origin.x + planBand(plan, g.tick).near;
    Object.assign(bot, { x: near - 5, z: 2 });
    expect(liftBotCommand(g, bot, { ...idle(), x: 1, z: 0 }).x).toBeLessThan(0);
    Object.assign(bot, { x: near - firePlanRules.lift.followGap, z: 2 });
    expect(liftBotCommand(g, bot, { ...idle(), x: 1, z: 0 }).x).toBe(0);
    // Out of its lane, or on the other side, he goes on.
    Object.assign(bot, { x: near - 5, z: 60 });
    expect(liftBotCommand(g, bot, { ...idle(), x: 1, z: 0 }).x).toBe(1);
  });

  it("bot defenders fire the SOS when the enemy is out in the box in numbers, and only then", () => {
    const g = new Game(new WorldCollision(open), true, 5000, 9, undefined, { map: open, humanPlayerIds: [], teamSize: 8 });
    g.tick = artilleryRules.initialDelay;
    const bot = g.players.find((q) => q.team === "red")!;
    Object.assign(bot, { x: 40, z: 0, y: groundHeight(40, 0, g.map) });
    for (const q of g.players) q.protectedUntil = 0;
    while (g.tick % 30 !== (bot.id + 15) % 30) g.tick++;
    expect(botSosCall(g, bot)).toBe(false);
    const box = sosFrame(g, bot);
    const attackers = g.players.filter((q) => q.team === "blue").slice(0, firePlanRules.botCrowd);
    attackers.forEach((q, i) =>
      Object.assign(q, {
        x: box.origin.x + box.dir.x * 8,
        z: box.origin.z + (i - 1.5) * 6,
        y: groundHeight(box.origin.x, box.origin.z, g.map),
      }),
    );
    expect(botSosCall(g, bot)).toBe(true);
    // Not while the side's guns are reloading.
    g.artillery.readyAt.red = g.tick + 100;
    expect(botSosCall(g, bot)).toBe(false);
  });
});
