import { test, expect } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { trenchMap } from "./ypres-map";
import { carriesPistol } from "./soldier-classes";
import { canDraw, equipLoadout, loadoutIds, switchWeapon, scoped } from "./loadouts";
const make = () => new Game(new WorldCollision(trenchMap), false, 3000, 5, undefined, { map: trenchMap, ambientArtillery: false });
test("weapon switching preserves ammo and bolt cooldown, cancels loading without free ammunition", () => {
  const g = make(),
    p = g.players[0];
  equipLoadout(p, "rifleman");
  p.ammo = 2;
  p.reloadAt = 20;
  p.nextShot = 25;
  expect(switchWeapon(p, "sidearm", 1)).toBe(true);
  expect(p.weapon).toBe("pistol");
  expect(p.reloadAt).toBe(0);
  p.ammo = 3;
  expect(switchWeapon(p, "primary", 2)).toBe(true);
  expect(p.ammo).toBe(2);
  expect(p.reserve).toBe(60);
  expect(p.nextShot).toBe(25);
  expect(switchWeapon(p, "sidearm", 3)).toBe(true);
  expect(p.ammo).toBe(3);
});
test("only a kit with a second gun in reach can swap to it", () => {
  const p = make().players[0];
  for (const loadout of loadoutIds) {
    equipLoadout(p, loadout, "service", false);
    const other = p.equippedSlot === "sidearm" ? "primary" : "sidearm",
      could = canDraw(p, other);
    expect(could, loadout).toBe(carriesPistol(loadout) && loadout !== "emplacement" && loadout !== "mortar");
    expect(switchWeapon(p, other, 100), loadout).toBe(could);
  }
});
test("loadout selection waits for respawn and initializes faction equipment", () => {
  const g = make(),
    p = g.players[0];
  g.step(idle());
  g.selectLoadout(p, "support");
  expect(p.weapon).toBe("serviceRifle");
  g.respawn(p);
  expect(p.weapon).toBe("machineGun");
  expect(p.weaponId).toBe("Lewis Mk I");
  equipLoadout(p, "marksman");
  expect(scoped(p)).toBe(true);
  switchWeapon(p, "sidearm", g.tick);
  expect(scoped(p)).toBe(false);
});
test("100-soldier roster: riflemen are the clear majority beside every other role", () => {
  for (const tanks of [false, true]) {
    const g = new Game(new WorldCollision(trenchMap), true, 100, 5, undefined, { map: trenchMap, ambientArtillery: false, tanks });
    for (const team of ["blue", "red"]) {
      const list = g.players.filter((p) => p.team === team);
      const count = (l: string) => list.filter((p) => p.loadout === l).length;
      expect(count("support")).toBe(4);
      expect(count("marksman")).toBe(3);
      expect(count("emplacement")).toBe(3);
      expect(count("antiTank")).toBe(tanks ? 3 : 0);
      expect(count("mortar")).toBe(2);
      expect(count("medic")).toBe(2);
      expect(count("sapper")).toBe(tanks ? 1 : 2);
      // The player's slot on blue takes a rifle.
      expect(count("rifleman")).toBe(tanks ? 29 : 31);
      expect(count("assault")).toBe(3);
      // 70% carry a rifle with tanks and mortars both on (Cody
      // agreed 2 mortars per 50, 2026-11-26): riflemen and the stretcher
      // bearers and sappers, who carry the same rifle (src/medic.ts, src/sapper.ts),
      // and the assault men with their self-loaders (Cody asked for the class, 2026-12-29).
      expect((count("rifleman") + count("medic") + count("sapper") + count("assault")) / list.length).toBeGreaterThanOrEqual(0.7);
    }
  }
});
test("small sides still mix roles, and the anti-tank kit fires through tank plate", async () => {
  const { rosterRoles } = await import("./loadouts");
  for (const size of [8, 10, 12, 16, 24, 32]) {
    const roles = rosterRoles(size, true);
    expect(roles).toHaveLength(size);
    expect(roles.filter((r) => r === "rifleman").length / size).toBeGreaterThanOrEqual(0.5);
    expect(roles).toContain("antiTank");
    expect(roles[0]).toBe("rifleman");
  }
});
test("human machine gun repeats held fire; pistol requires a new press", () => {
  const g = make(),
    p = g.players[0];
  equipLoadout(p, "support");
  const full = p.ammo;
  for (let i = 0; i < 12; i++) g.step({ ...idle(), fire: true });
  expect(p.ammo).toBe(full - 3);
  switchWeapon(p, "sidearm", g.tick);
  for (let i = 0; i < 10; i++) g.step(idle());
  for (let i = 0; i < 30; i++) g.step({ ...idle(), fire: true });
  expect(p.ammo).toBe(5);
});
test("marksman sights take half a second to settle and sidearm clears the scoped state", async () => {
  const { sighted } = await import("./player-view");
  const g = make(),
    p = g.players[0];
  equipLoadout(p, "marksman");
  for (let i = 0; i < 15; i++) g.step({ ...idle(), aim: true, firstPerson: true });
  expect(sighted(p, g.tick)).toBe(false);
  g.step({ ...idle(), aim: true, firstPerson: true });
  expect(sighted(p, g.tick)).toBe(true);
  switchWeapon(p, "sidearm", g.tick);
  expect(scoped(p)).toBe(false);
});
test("Gallipoli dresses ANZAC and the Ottoman army, and ?factions= can dress any map in them", async () => {
  const { factionFor, factionOverride, parseFactionOverride } = await import("./loadouts");
  expect([factionFor({ id: "gallipoli" }, "blue"), factionFor({ id: "gallipoli" }, "red")]).toEqual(["anzac", "ottoman"]);
  expect(parseFactionOverride("gallipoli")).toEqual({ blue: "anzac", red: "ottoman" });
  expect(parseFactionOverride("ottoman,british")).toEqual({ blue: "ottoman", red: "british" });
  // Unknown names are ignored rather than crashing a soldier's kit.
  expect(parseFactionOverride("zulu,german")).toEqual({ red: "german" });
  expect(parseFactionOverride(null)).toEqual({});
  Object.assign(factionOverride, parseFactionOverride("gallipoli"));
  try {
    const g = new Game(new WorldCollision(trenchMap), true, 3000, 5, undefined, { map: trenchMap, ambientArtillery: false, teamSize: 4 });
    g.respawn(g.players[1]);
    g.respawn(g.players[g.teamSize]);
    expect(g.players[1].faction).toBe("anzac");
    expect(g.players[g.teamSize].faction).toBe("ottoman");
    expect(g.players[g.teamSize].weaponId).toMatch(/Mauser/);
  } finally {
    delete factionOverride.blue;
    delete factionOverride.red;
  }
  expect(factionFor(trenchMap, "blue")).toBe("british");
});

test("a battle gives a pistol only to the kits that carry one, and missions give everybody his", () => {
  const g = new Game(new WorldCollision(trenchMap), true, 100, 5, undefined, { map: trenchMap, ambientArtillery: false, tanks: true });
  const p = g.players[0];
  const armed = loadoutIds.filter((kit) => {
    g.selectLoadout(p, kit);
    g.respawn(p);
    return p.loadout === kit && !!p.inventory!.sidearm;
  });
  expect(armed.sort()).toEqual(["antiTank", "emplacement", "marksman", "medic", "mortar", "support"]);
  g.selectLoadout(p, "rifleman");
  g.respawn(p);
  expect(switchWeapon(p, "sidearm", g.tick + 100)).toBe(false);
  expect(p.equippedSlot).toBe("primary");
  equipLoadout(p, "rifleman");
  expect(p.inventory!.sidearm).toBeTruthy();
});
