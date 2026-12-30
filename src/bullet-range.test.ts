import { expect, it } from "vitest";
import { BattleFxCore, battleFxLimits, earthTint } from "./battle-fx";
import { roundRules } from "./round-wakes";
import { battlefields } from "./battlefields";
import { FxQuads } from "./engine/render/fx-quads";
import { equipLoadout, switchWeapon } from "./loadouts";
import { testYard } from "./map";
import { Game } from "./simulation";
import { flandersSkyMap } from "./flight-map";
import { spentRound, projectileRange } from "./combat-rules";
import { botSettingsFor, botLongRange, botReach, botEngagementCap } from "./bot-settings";
import { WorldCollision } from "./collision-world";
import { difficulties } from "./sim-types";
import { idle } from "./command";
import { weaponStats } from "./weapon-stats";

// Cody (2026-12-07): rounds fly at least as far as the longest shot any
// battlefield allows, and every round can be seen in flight.
it("carries every round past the longest shot on any battlefield", () => {
  for (const map of battlefields) expect(projectileRange, map.id).toBeGreaterThan(Math.hypot(map.width, map.depth));
});

function range() {
  const map = { ...testYard, width: 700, depth: 700, boxes: [] };
  const g = new Game(new WorldCollision(map), true, 3000, 42, undefined, { wounds: false, map, ambientArtillery: false, teamSize: 1 });
  g.commandOverride = () => idle();
  const [shooter, target] = g.players;
  Object.assign(shooter, { x: 0, y: 0, z: 0, protectedUntil: 0 });
  Object.assign(target, { x: 40, y: 0, z: 0, protectedUntil: 0 });
  return { g, shooter };
}

it.each(weaponStats.filter((w) => w.role !== "emplaced"))("gives the $name its full reach", (w) => {
  const { g, shooter } = range();
  shooter.faction = w.faction;
  equipLoadout(
    shooter,
    w.role === "scoped"
      ? "marksman"
      : w.role === "periscope"
        ? "periscope"
        : w.role === "machineGun"
          ? "support"
          : w.role === "antiTank"
            ? "antiTank"
            : "rifleman",
    w.role === "carbine" ? "carbine" : "service",
  );
  if (w.role === "pistol") {
    expect(switchWeapon(shooter, "sidearm", g.tick)).toBe(true);
    for (let i = 0; i < 10; i++) g.step(idle());
  }
  g.step({ ...idle(), fire: true, firstPerson: true, yaw: Math.PI });
  const shot = g.projectiles[0];
  expect(shot.remaining).toBe(projectileRange);
  const start = { x: shot.x, z: shot.z };
  // Fly it out level over the open ground until it is spent.
  shot.vy = 0;
  shot.y = 1.5;
  let last = { ...start };
  for (let i = 0; i < 120 && g.projectiles.some((p) => p.id === shot.id); i++) {
    last = { x: shot.x, z: shot.z };
    g.step(idle());
  }
  expect(Math.hypot(last.x - start.x, last.z - start.z)).toBeGreaterThan(250);
});

it("drops a round once it leaves the battlefield or climbs above anything it could strike", () => {
  const map = battlefields.find((m) => m.id === "trenches")!;
  expect(spentRound(map, { x: 0, y: 2, z: 0, vx: 0, vy: 0, vz: 0 })).toBe(false);
  expect(spentRound(map, { x: map.width / 2 + 3, y: 2, z: 0, vx: 9, vy: 0, vz: 0 })).toBe(true);
  expect(spentRound(map, { x: 0, y: 2, z: -map.depth / 2 - 3, vx: 0, vy: 0, vz: -9 })).toBe(true);
  expect(spentRound(map, { x: 0, y: 130, z: 0, vx: 0, vy: 50, vz: 0 })).toBe(true);
  // A round falling back through that height is still live.
  expect(spentRound(map, { x: 0, y: 130, z: 0, vx: 0, vy: -50, vz: 0 })).toBe(false);
  // Aeroplanes fight far above that over Flanders.
  expect(spentRound(flandersSkyMap, { x: 0, y: 400, z: 0, vx: 0, vy: 50, vz: 0 })).toBe(false);
  // Fired in from an aeroplane going round the edge of a small map, it is still on its way.
  expect(spentRound(map, { x: map.width / 2 + 3, y: 20, z: 0, vx: -9, vy: -5, vz: 0 })).toBe(false);
});

it("keeps bots firing only within their own engagement range, not the round's reach", () => {
  expect(botEngagementCap).toBeLessThan(projectileRange / 4);
  // Across open ground up to botLongRange.reach (Cody, 2026-12-19), with
  // long shots loosened by botLongAim; never near the round's reach.
  for (const map of battlefields)
    for (const d of difficulties) expect(botReach(botSettingsFor(map, d)), `${map.id} ${d}`).toBeLessThanOrEqual(botLongRange.reach);
  expect(botLongRange.reach).toBeLessThan(projectileRange / 4);
});

it.each(["ball", "own", "tracer", "snap"] as const)("draws every %s round pixels wide, even end-on and far away", (kind) => {
  const eye = { x: 0, y: 2, z: 0 };
  for (const [z, dz] of [
    [-200, -1],
    [-20, -1],
    [-150, 0],
  ] as const) {
    const c = new BattleFxCore(() => 0, { quality: "high", night: false, earth: earthTint("earth") });
    c.streaks.push({ x: 0, y: 2, z, dx: dz ? 0 : 1, dy: 0, dz, length: 3, kind });
    const fire = new FxQuads(battleFxLimits.fire + 600),
      smoke = new FxQuads(battleFxLimits.smoke + 300);
    fire.begin([eye.x, eye.y, eye.z], [1, 0, 0], [0, 1, 0]);
    smoke.begin([eye.x, eye.y, eye.z], [1, 0, 0], [0, 1, 0]);
    c.write(fire, smoke, eye);
    // A streak, which has no width to show when it comes straight at the eye, and a head of a few squares.
    const streak = dz ? 0 : 1;
    expect(smoke.end()).toBe(streak + 3);
    expect(fire.end()).toBe(streak + 4);
    // The head is a camera-facing sprite: it shows even when the streak is seen end-on, inside its dark rim.
    const width = ({ positions: p }: FxQuads) =>
      Math.hypot(p[streak * 12 + 3] - p[streak * 12], p[streak * 12 + 4] - p[streak * 12 + 1], p[streak * 12 + 5] - p[streak * 12 + 2]) /
      Math.abs(z);
    const { minAngle, head, rim } = roundRules[kind];
    expect(width(fire)).toBeGreaterThanOrEqual(minAngle * head * 0.99);
    expect(width(smoke)).toBeGreaterThanOrEqual((minAngle * head + rim) * 0.99);
    // Filled from edge to edge: a soft picture this small would fade to nothing.
    expect(new Set([0, 2, 4, 6].map((i) => fire.uvs[streak * 8 + i])).size).toBe(1);
  }
});

it("draws the player's own rounds plainest of all", () => {
  for (const kind of ["ball", "tracer", "snap"] as const) {
    expect(roundRules.own.minAngle * roundRules.own.head).toBeGreaterThan(1.5 * roundRules[kind].minAngle * roundRules[kind].head);
    expect(roundRules.own.rim).toBeGreaterThan(roundRules[kind].rim);
  }
});
