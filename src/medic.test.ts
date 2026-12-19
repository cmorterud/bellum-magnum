import { expect, test } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import type { Soldier } from "./sim-types";
import { idle } from "./command";
import { industrialMap, groundHeight } from "./map";
import { downedRules } from "./downed";
import { medicRules } from "./medic";
import { equipLoadout, rosterRoles } from "./loadouts";
import { issuedKits } from "./issued-kits";
import { careHud } from "./downed-hud";

const open = { ...industrialMap, boxes: [] };
function game(bots = true, teamSize = 4) {
  const g = new Game(new WorldCollision(open), bots, 60000, 7, undefined, {
    map: open,
    teamSize,
    ambientArtillery: false,
    assaults: false,
  });
  for (const p of g.players) p.protectedUntil = 0;
  return g;
}
const place = (g: Game, p: Soldier, x: number, z: number) => Object.assign(p, { x, z, y: groundHeight(x, z, g.map), vx: 0, vz: 0 });
const hurt = (g: Game, p: Soldier, amount: number, source: number) =>
  (g as any).damage(p, amount, source, "red", { kind: "bullet", weapon: "Rifle", zone: "chest" });

test("a stretcher bearer bandages a downed man in 1.5 s and gets him up with 70 health", () => {
  const g = game(),
    medic = g.players[0],
    p = g.players[1],
    red = g.players.find((q) => q.team === "red")!;
  equipLoadout(medic, "medic");
  g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
  place(g, medic, 0, 0);
  place(g, p, 1.2, 0);
  hurt(g, p, 100, red.id);
  expect(p.downed).toBeTruthy();
  for (let i = 0; i < medicRules.bandageTicks - 1; i++) g.step({ ...idle(), interact: true });
  expect(p.downed).toBeTruthy();
  g.step({ ...idle(), interact: true });
  expect(p.downed).toBeNull();
  expect(p.hp).toBe(medicRules.reviveHp);
  expect(medicRules.bandageTicks).toBeLessThan(downedRules.bandageTicks / 2);
});

test("a stretcher bearer dresses a hurt man on his feet back to full, and only a stretcher bearer can", () => {
  for (const kit of ["medic", "rifleman"] as const) {
    const g = game(),
      me = g.players[0],
      p = g.players[1],
      red = g.players.find((q) => q.team === "red")!;
    equipLoadout(me, kit);
    g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
    place(g, me, 0, 0);
    place(g, p, 1.2, 0);
    hurt(g, p, 50, red.id);
    expect(p.hp).toBe(50);
    if (kit === "medic") expect(careHud(g, me, "F")).toContain("DRESS");
    for (let i = 0; i < medicRules.dressTicks; i++) g.step({ ...idle(), interact: true });
    expect(p.hp).toBe(kit === "medic" ? 100 : 50);
    if (kit === "medic") expect(g.events.some((e) => e.type === "dressed" && e.actor === p.id && e.by === me.id)).toBe(true);
  }
});

test("a bot stretcher bearer walks to a hurt comrade and dresses him", () => {
  const g = game();
  const blue = g.players.filter((q) => q.team === "blue"),
    red = g.players.filter((q) => q.team === "red");
  for (const q of red) {
    place(g, q, 200, 200);
    q.protectedUntil = Infinity;
  }
  const medic = blue.find((q) => q.id !== 0)!,
    p = blue.find((q) => q.id !== 0 && q !== medic)!;
  equipLoadout(medic, "medic");
  for (const q of blue) place(g, q, -40, 30);
  place(g, medic, -6, 0);
  place(g, p, 0, 0);
  const still = new Set([...blue.filter((q) => q !== medic).map((q) => q.id), ...red.map((q) => q.id)]);
  g.commandOverride = (_, q) => (still.has(q.id) ? { ...idle(), yaw: q.yaw } : (undefined as any));
  hurt(g, p, 50, red[0].id);
  for (let i = 0; i < 30 * 10 && p.hp < 100; i++) g.step(idle());
  expect(p.hp).toBe(100);
});

test("every army issues stretcher bearers, and bot sides carry a few", () => {
  for (const faction of ["british", "german", "french", "anzac", "ottoman"] as const)
    expect(issuedKits(open as any, faction)).toContain("medic");
  const roles = rosterRoles(50);
  const medics = roles.filter((r) => r === "medic").length;
  expect(medics).toBeGreaterThanOrEqual(2);
  expect(roles.filter((r) => r === "rifleman").length).toBeGreaterThan(roles.length / 2);
});
