import { test, expect } from "vitest";
import { battlefields } from "./battlefields";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { issuedKits, kitDetail, takesKeys } from "./loadout-picker";
import { weaponTriangles } from "./kit-render";
import { weaponStats } from "./weapon-stats";
import { byClass } from "./soldier-classes";
import { mortarRules } from "./mortar-stats";
import { factionFor, type Loadout } from "./loadouts";

const map = (id: string) => battlefields.find((m) => m.id === id)!;

test("each army is offered only the kits it issues on that front", () => {
  expect(issuedKits(map("trenches"), "british")).toEqual([
    "rifleman",
    "assault",
    "marksman",
    "support",
    "emplacement",
    "mortar",
    "medic",
    "sapper",
    "spy",
    "antiTank",
  ]);
  // Gallipoli, 1915: a periscope rifle, no light machine gun, no tanks.
  expect(issuedKits(map("gallipoli"), "anzac")).toEqual([
    "rifleman",
    "assault",
    "marksman",
    "periscope",
    "emplacement",
    "mortar",
    "medic",
    "sapper",
    "spy",
  ]);
  // Fort Vaux has no artillery, so no mortar; no tanks either.
  expect(issuedKits(map("fort-vaux"), "french")).toEqual([
    "rifleman",
    "assault",
    "marksman",
    "support",
    "emplacement",
    "medic",
    "sapper",
    "spy",
  ]);
});

test("the screen shows what the soldier actually spawns with", () => {
  for (const m of battlefields) {
    if (m.id === "training") continue;
    const game = new Game(new WorldCollision(m), false, 30, 7, undefined, { map: m, teamSize: 4, ambientArtillery: false, tanks: true });
    const p = game.players[0];
    for (const loadout of issuedKits(m, p.faction!)) {
      game.selectLoadout(p, loadout as Loadout);
      game.respawn(p);
      const kit = kitDetail(m, loadout, true, p.faction);
      expect(kit.primary.id, `${m.id} ${loadout}`).toBe(p.inventory!.primary.id);
      expect(kit.sidearm?.id, `${m.id} ${loadout}`).toBe(p.inventory!.sidearm?.id);
      const thrown = [...kit.equipment, ...(loadout === "assault" || loadout === "antiTank" ? [kit.own] : [])];
      const count = thrown.reduce((n, i) => n + (i.icon === "grenade" || i.icon === "bag" ? (i.count ?? 0) : 0), 0);
      expect(count, `${m.id} ${loadout} grenades`).toBe(p.grenades);
    }
  }
  // A battle on every battlefield, each building its route graph as it places
  // its soldiers (0.4-1.8 s on the trench and village fields): 3.6 s here,
  // and 4.5-5.2 s since trench spawns ask for a route to the front, which
  // has Ypres and the night raid build theirs too.
}, 20_000);

test("stats come from the weapon tables", () => {
  const rifle = kitDetail(map("trenches"), "rifleman");
  const smle = weaponStats.find((w) => w.name === "SMLE Mk III")!;
  const value = (label: string) => rifle.stats.find((s) => s.label === label)!.value;
  expect(value("Damage")).toBe(`${smle.damage.chest}`);
  expect(value("Ammunition")).toBe(`${smle.magazine + smle.reserve}`);
  expect(value("Reload")).toBe(`${smle.reloadSeconds} s`);
  for (const s of rifle.stats) expect(s.score).toBeGreaterThan(0), expect(s.score).toBeLessThanOrEqual(1);
  // The anti-tank kit says how many hits stop a tank.
  expect(kitDetail(map("spring-offensive"), "antiTank", true, "german").stats.some((s) => s.label === "Against tanks")).toBe(true);
});

test("set-up kits show the packed gun and the pistol in hand", () => {
  const gun = kitDetail(map("trenches"), "emplacement");
  expect(gun.carried?.name).toBe("Vickers");
  expect(gun.stats[0].value).toBe(`${gun.sidearm!.damage}`);
  const mortar = kitDetail(map("gallipoli"), "mortar");
  expect(mortar.carried?.name).toBe("Garland trench mortar");
  expect(mortar.carried?.stats.find((s) => s.label === "Bombs")?.value).toBe(`${mortarRules.bombs}`);
});

test("front-specific details: carbines indoors, no gas at Gallipoli, the anti-tank lock", () => {
  expect(kitDetail(map("fort-vaux"), "rifleman").primary.stats?.role).toBe("carbine");
  expect(kitDetail(map("gallipoli"), "rifleman").equipment.some((i) => i.icon === "mask")).toBe(false);
  expect(kitDetail(map("trenches"), "rifleman").equipment.some((i) => i.icon === "mask")).toBe(true);
  expect(kitDetail(map("gallipoli"), "rifleman").equipment.find((i) => i.icon === "grenade")?.name).toBe("Jam-tin bomb");
  expect(kitDetail(map("trenches"), "antiTank", false).locked).toBeTruthy();
  expect(kitDetail(map("trenches"), "antiTank", true).locked).toBeUndefined();
});

test("every hand weapon on offer has a model to draw", () => {
  for (const m of battlefields)
    for (const team of ["blue", "red"] as const) {
      const faction = factionFor(m, team);
      for (const loadout of issuedKits(m, faction)) {
        const kit = kitDetail(m, loadout, true, faction);
        if (kit.primary.kind === "rifle") continue; // the training rifle has no model
        expect(weaponTriangles(kit.primary.kind, kit.primary.id).length, `${m.id} ${faction} ${loadout}`).toBeGreaterThan(50);
      }
    }
});

test("the menu shows seven classes and puts every kit inside one", () => {
  const classes = byClass(issuedKits(map("trenches"), "british"));
  expect(classes.map((c) => c.id)).toEqual(["rifleman", "assault", "sniper", "gunner", "medic", "sapper", "spy"]);
  expect(classes.flatMap((c) => c.kits).sort()).toEqual([...issuedKits(map("trenches"), "british")].sort());
  expect(classes.find((c) => c.id === "gunner")!.kits).toEqual(["support", "emplacement", "mortar"]);
  // No light machine gun at Gallipoli: the gunner has the other two.
  expect(byClass(issuedKits(map("gallipoli"), "anzac")).find((c) => c.id === "gunner")!.kits).toEqual(["emplacement", "mortar"]);
});

test("a key pressed by touch or a controller comes from the window, and is no error", () => {
  // As in a browser, where the window has no closest().
  expect(takesKeys(new EventTarget())).toBe(false);
  expect(takesKeys(null)).toBe(false);
  const inside = (found: unknown) => Object.assign(new EventTarget(), { closest: () => found });
  expect(takesKeys(inside({}))).toBe(true);
  expect(takesKeys(inside(null))).toBe(false);
});
