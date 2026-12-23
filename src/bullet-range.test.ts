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
  expect(spentRound(map, { x: 0, y: 2, z: 0, vy: 0 })).toBe(false);
  expect(spentRound(map, { x: map.width / 2 + 3, y: 2, z: 0, vy: 0 })).toBe(true);
  expect(spentRound(map, { x: 0, y: 2, z: -map.depth / 2 - 3, vy: 0 })).toBe(true);
  expect(spentRound(map, { x: 0, y: 130, z: 0, vy: 50 })).toBe(true);
  // A round falling back through that height is still live.
  expect(spentRound(map, { x: 0, y: 130, z: 0, vy: -50 })).toBe(false);
  // Aeroplanes fight far above that over Flanders.
  expect(spentRound(flandersSkyMap, { x: 0, y: 400, z: 0, vy: 50 })).toBe(false);
});

it("keeps bots firing only within their own engagement range, not the round's reach", () => {
  expect(botEngagementCap).toBeLessThan(projectileRange / 4);
  // Across open ground up to botLongRange.reach (Cody, 2026-12-19), with
  // long shots loosened by botLongAim; never near the round's reach.
  for (const map of battlefields)
    for (const d of difficulties) expect(botReach(botSettingsFor(map, d)), `${map.id} ${d}`).toBeLessThanOrEqual(botLongRange.reach);
  expect(botLongRange.reach).toBeLessThan(projectileRange / 4);
});

it("draws every ball round at least a couple of pixels wide, even end-on and far away", () => {
  const eye = { x: 0, y: 2, z: 0 };
  for (const [z, dz] of [
    [-200, -1],
    [-20, -1],
    [-150, 0],
  ] as const) {
    const c = new BattleFxCore(() => 0, { quality: "high", night: false, earth: earthTint("earth") });
    c.streaks.push({ x: 0, y: 2, z, dx: dz ? 0 : 1, dy: 0, dz, length: 3, kind: "ball" });
    const fire = new FxQuads(battleFxLimits.fire + 600),
      smoke = new FxQuads(battleFxLimits.smoke + 300);
    fire.begin([eye.x, eye.y, eye.z], [1, 0, 0], [0, 1, 0]);
    smoke.begin([eye.x, eye.y, eye.z], [1, 0, 0], [0, 1, 0]);
    c.write(fire, smoke, eye);
    // A streak, which has no width to show when it comes straight at the eye, and a glint at its head.
    expect(smoke.end()).toBe(dz ? 0 : 1);
    expect(fire.end()).toBe(1);
    // The glint is a camera-facing sprite: it shows even when the streak is seen end-on.
    const p = fire.positions,
      width = Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]);
    expect(width / Math.abs(z)).toBeGreaterThanOrEqual(roundRules.minAngle * roundRules.head * 0.99);
  }
});
