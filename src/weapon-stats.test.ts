import { carriesPistol } from "./soldier-classes";
import { expect, it } from "vitest";
import { equipLoadout, factions, kitFor, riflemanWeapon, switchWeapon } from "./loadouts";
import { fortVauxMap } from "./fort-vaux-map";
import { trenchMap } from "./ypres-map";
import {
  armoryFactions,
  issuedTo,
  damageAt,
  gameMuzzleVelocity,
  infantryMuzzleVelocity,
  hitZones,
  reloadDuration,
  shotInterval,
  shotsToKill,
  soldierHealth,
  timeToKill,
  weaponStats,
  weaponTicksPerSecond,
} from "./weapon-stats";

import { armWith } from "./weapon-drops";
import { foundWeapon } from "./close-quarters";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { testYard } from "./map";
import { weaponProfiles } from "./weapons";

it("gives every Armory faction a rifle, scoped rifle, pistol, both machine-gun variants and an anti-tank kit", () => {
  for (const f of armoryFactions) {
    expect(factions[f].name).toBeTruthy();
    // The two armies that fight inside Fort Vaux also have a carbine. The
    // Gallipoli armies (1915) had no light machine gun and met no tanks.
    const carbine = f === "french" || f === "german" ? ["carbine"] : [];
    const gallipoli = f === "anzac" || f === "ottoman";
    // Found on every field by either side, never issued.
    const found = ["shotgun", "submachineGun"];
    for (const role of found) expect(weaponStats.some((w) => issuedTo(w, f) && w.role === role)).toBe(true);
    expect(
      weaponStats
        .filter((w) => issuedTo(w, f) && !found.includes(w.role))
        .map((w) => w.role)
        .sort(),
    ).toEqual(
      f === "anzac"
        ? ["emplaced", "periscope", "pistol", "rifle", "scoped", "semiAuto"]
        : gallipoli
          ? ["emplaced", "pistol", "rifle", "scoped", "semiAuto"]
          : ["antiTank", ...carbine, "emplaced", "machineGun", "pistol", "rifle", "scoped", "semiAuto"],
    );
  }
  expect(new Set(weaponStats.map((w) => w.id)).size).toBe(weaponStats.length);
  // One row per weapon name: an army that shares a weapon lists it, rather than copying it.
  expect(new Set(weaponStats.map((w) => w.name)).size).toBe(weaponStats.length);
});

it("issues ANZAC the British rifles and pistol, and the Ottomans their own Mausers", () => {
  expect(factions.anzac).toMatchObject({
    rifle: "SMLE Mk III",
    scoped: "Scoped SMLE",
    pistol: "Webley Mk VI",
    support: undefined,
    antiTank: undefined,
  });
  expect(factions.ottoman).toMatchObject({
    rifle: "Mauser 1903",
    scoped: "Scoped Mauser 1903",
    pistol: "Mauser C96",
    support: undefined,
    antiTank: undefined,
  });
  // Same role, same numbers: the Mauser is worked like the other five-round rifles.
  const mauser = weaponStats.find((w) => w.id === "mauser1903")!,
    gewehr = weaponStats.find((w) => w.id === "gewehr98")!;
  expect([mauser.magazine, mauser.reloadSeconds, mauser.roundsPerMinute]).toEqual([
    gewehr.magazine,
    gewehr.reloadSeconds,
    gewehr.roundsPerMinute,
  ]);
  expect(weaponStats.find((w) => w.id === "c96")!.approximate).toBeTruthy();
});

it("sends Support out with a rifle in an army without a light machine gun", () => {
  const g = new Game(new WorldCollision(testYard), true, 1000, 3, undefined, {
    wounds: false,
    map: testYard,
    ambientArtillery: false,
    teamSize: 2,
  });
  const p = g.players[1];
  p.faction = "ottoman";
  equipLoadout(p, "support");
  expect(p.weapon).toBe("serviceRifle");
  expect(p.weaponId).toBe("Mauser 1903");
  p.faction = "anzac";
  equipLoadout(p, "emplacement");
  expect(p.inventory!.sidearm!.id).toBe("Webley Mk VI");
});

it("follows the damage design rules", () => {
  for (const w of weaponStats) {
    for (const z of hitZones) expect(w.damage[z.id]).toBeGreaterThan(0);
    // Limbs always take less than the stomach, and the stomach less than the chest.
    expect(w.damage.arms).toBeLessThan(w.damage.stomach);
    expect(w.damage.legs).toBeLessThan(w.damage.stomach);
    expect(w.damage.stomach).toBeLessThanOrEqual(w.damage.chest);
    if (w.role === "rifle" || w.role === "carbine" || w.role === "periscope") {
      // A player's rifle, carbine or periscope rifle kills with one hit to the head or chest and two to the stomach.
      expect(shotsToKill(w, "head")).toBe(1);
      expect(shotsToKill(w, "chest")).toBe(1);
      // A bot's leaves a man at full health standing.
      expect(damageAt(w, "chest", 0, true)).toBe(85);
      expect(shotsToKill(w, "stomach")).toBe(2);
    } else if (w.role === "antiTank") {
      // Every anti-tank weapon goes through tank plate. Armour-piercing
      // rounds in a service rifle hit soldiers like ball; the Tankgewehr's
      // 13.2 mm round kills with any hit to the body.
      expect(w.armour!.hull).toBeGreaterThan(0);
      if (w.magazine === 1) for (const z of ["head", "chest", "stomach"] as const) expect(shotsToKill(w, z)).toBe(1);
      else {
        expect(shotsToKill(w, "head")).toBe(1);
        expect(shotsToKill(w, "chest")).toBe(1);
        expect(damageAt(w, "chest", 0, true)).toBe(85);
      }
    } else if (w.role === "scoped") {
      // A player's scoped rifle kills with any hit to the head, chest or stomach (Cody, 2026-12-29).
      for (const z of ["head", "chest", "stomach"] as const) expect(shotsToKill(w, z, 300)).toBe(1);
      for (const z of ["arms", "legs"] as const) expect(shotsToKill(w, z)).toBeGreaterThan(1);
      // A bot's leaves a man hit in the stomach standing, and still kills through the chest.
      expect(damageAt(w, "stomach", 0, true)).toBe(80);
      expect(damageAt(w, "chest", 0, true)).toBeGreaterThanOrEqual(soldierHealth);
    } else if (w.role === "semiAuto") {
      // Three to the chest up close, four across a field, and quicker about it than a bot's bolt-action, which needs two (Cody, 2026-12-29).
      expect(shotsToKill(w, "chest")).toBe(3);
      expect(shotsToKill(w, "chest", 100)).toBe(4);
      expect(shotsToKill(w, "head")).toBe(1);
      expect(timeToKill(w, "chest")).toBeLessThan(shotInterval(weaponStats.find((r) => r.id === "smle")!) / weaponTicksPerSecond);
    } else if (w.role === "shotgun") {
      // The whole load in a man's chest or stomach kills him up close, and nowhere near it across open ground.
      expect(shotsToKill(w, "chest")).toBe(1);
      expect(shotsToKill(w, "stomach")).toBe(1);
      expect(shotsToKill(w, "chest", 40)).toBeGreaterThan(2);
    } else {
      expect(shotsToKill(w, "chest")).toBeGreaterThanOrEqual(3);
      expect(shotsToKill(w, "chest")).toBeLessThanOrEqual(4);
    }
  }
});

it("derives hits and time to kill, and game velocity, from the stats", () => {
  const lewis = weaponStats.find((w) => w.id === "lewis")!;
  expect(shotsToKill(lewis, "chest")).toBe(Math.ceil(soldierHealth / 38));
  expect(timeToKill(lewis, "chest")).toBeCloseTo(((3 - 1) * 60) / 450, 6);
  const smle = weaponStats.find((w) => w.id === "smle")!;
  expect(timeToKill(smle, "head")).toBe(0);
  expect(timeToKill(smle, "chest")).toBe(0);
  expect(timeToKill(smle, "stomach")).toBe(shotInterval(smle) / weaponTicksPerSecond);
  expect(gameMuzzleVelocity(weaponStats.find((w) => w.id === "smle")!)).toBe(infantryMuzzleVelocity);
  const fastest = [...weaponStats].sort((a, b) => gameMuzzleVelocity(b) - gameMuzzleVelocity(a))[0];
  expect(fastest.faction).toBe("german");
});

it("gives every infantry-carried weapon one muzzle velocity, with slower pistols", () => {
  const carried = weaponStats.filter((w) => w.role !== "pistol" && w.role !== "emplaced");
  expect(new Set(carried.map((w) => w.role))).toEqual(
    new Set(["rifle", "semiAuto", "carbine", "scoped", "periscope", "machineGun", "antiTank", "shotgun", "submachineGun"]),
  );
  for (const w of carried) expect(gameMuzzleVelocity(w)).toBe(infantryMuzzleVelocity);
  for (const w of weaponStats.filter((w) => w.role === "pistol")) expect(gameMuzzleVelocity(w)).toBeLessThan(infantryMuzzleVelocity);
  for (const kind of ["rifle", "serviceRifle", "machineGun"] as const)
    expect(weaponProfiles[kind].projectileSpeed).toBe(infantryMuzzleVelocity);
});

function weaponRange() {
  const map = { ...testYard, boxes: [] };
  const g = new Game(new WorldCollision(map), true, 3000, 42, undefined, { wounds: false, map, ambientArtillery: false, teamSize: 1 });
  g.commandOverride = () => idle();
  const [shooter, target] = g.players;
  Object.assign(shooter, { x: 0, y: 0, z: 24, protectedUntil: 0 });
  Object.assign(target, { x: 6, y: 0, z: -24, protectedUntil: 0 });
  return { g, shooter, target };
}

it.each(weaponStats.filter((w) => w.role !== "emplaced"))("uses the $name Armory profile when equipping, firing and reloading", (w) => {
  const { g, shooter } = weaponRange();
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
            : w.role === "semiAuto"
              ? "assault"
              : "rifleman",
    w.role === "carbine" ? "carbine" : "service",
  );
  // The close-quarters weapons are found, not issued.
  if (w.role === "shotgun" || w.role === "submachineGun") {
    armWith(g, shooter, foundWeapon(w.role === "shotgun" ? "shotgun" : "smg"));
    for (let i = 0; i < 20; i++) g.step(idle());
  }
  if (w.role === "pistol") {
    expect(switchWeapon(shooter, "sidearm", g.tick)).toBe(true);
    for (let i = 0; i < 10; i++) g.step(idle());
  }
  expect(shooter.weaponId).toBe(w.name);
  expect(shooter.ammo).toBe(w.magazine);
  expect(shooter.reserve).toBe(w.reserve);
  g.step({ ...idle(), fire: true, firstPerson: true });
  expect(shooter.ammo).toBe(w.magazine - 1);
  expect(shooter.nextShot - g.tick).toBe(shotInterval(w));
  const shot = g.projectiles[0];
  expect(Math.hypot(shot.vx, shot.vy, shot.vz)).toBeCloseTo(gameMuzzleVelocity(w));
  g.step({ ...idle(), reload: true });
  const ticks = reloadDuration(w);
  expect(shooter.reloadAt - g.tick).toBe(ticks);
  for (let i = 1; i < ticks; i++) g.step(idle());
  expect(shooter.ammo).toBe(w.magazine - 1);
  g.step(idle());
  expect(shooter.ammo).toBe(w.magazine);
  expect(shooter.reserve).toBe(w.reserve - 1);
});

it.each([
  ["head", 0, 1.7],
  ["chest", 0, 1.3],
  ["stomach", 0, 1.08],
  ["arms", 0.31, 1.24],
  ["legs", 0, 0.59],
] as const)("uses %s damage at the projectile impact, even after the shooter switches", (zone, x, y) => {
  const { g, shooter, target } = weaponRange();
  const w = weaponStats.find((w) => w.id === "smle")!;
  Object.assign(target, { x: 0, z: 0, yaw: 0 });
  // A horizontal round through the hit volume isolates zone selection from recoil.
  g.projectiles.push({
    actor: shooter.id,
    team: shooter.team,
    id: 1,
    weapon: "serviceRifle",
    weaponId: w.name,
    x,
    y,
    z: 1,
    vx: 0,
    vy: 0,
    vz: -192,
    remaining: 60,
    bornAt: 0,
    origin: { x, y, z: 12 },
  });
  expect(switchWeapon(shooter, "sidearm", 0)).toBe(true);
  g.step(idle());
  expect(target.hp).toBe(Math.max(0, soldierHealth - w.damage[zone]));
});

it.each(weaponStats.filter((w) => w.role === "rifle" || w.role === "carbine"))(
  "kills with one $name round to the chest from a player and two from a bot, or one to the head from either",
  (w) => {
    const hit = (g: Game, shooterId: number, team: (typeof g.players)[0]["team"], y: number) => {
      g.projectiles.push({
        actor: shooterId,
        team,
        id: g.projectiles.length + 1,
        weapon: "serviceRifle",
        weaponId: w.name,
        x: 0,
        y,
        z: 1,
        vx: 0,
        vy: 0,
        vz: -192,
        remaining: 60,
        bornAt: 0,
        origin: { x: 0, y, z: 12 },
      });
      g.step(idle());
    };
    for (const byBot of [false, true]) {
      const range = () => {
        const { g, shooter, target } = weaponRange();
        // The first soldier is the player; without him in the seat he is a bot.
        if (byBot) g.humanPlayerIds.length = 0;
        Object.assign(target, { x: 0, z: 0, yaw: 0 });
        return { target, fire: (y: number) => hit(g, shooter.id, shooter.team, y) };
      };
      const chest = range();
      chest.fire(1.3);
      if (byBot) {
        expect(chest.target.hp).toBe(soldierHealth - w.botDamage!.chest!);
        chest.fire(1.3);
      }
      expect(chest.target.hp).toBe(0);
      const head = range();
      head.fire(1.7);
      expect(head.target.hp).toBe(0);
    }
  },
);

it.each(weaponStats.filter((w) => w.role === "scoped"))(
  "kills with one $name round to the stomach from a player and two from a bot",
  (w) => {
    for (const byBot of [false, true]) {
      const { g, shooter, target } = weaponRange();
      if (byBot) g.humanPlayerIds.length = 0;
      Object.assign(target, { x: 0, z: 0, yaw: 0 });
      const fire = () => {
        g.projectiles.push({
          actor: shooter.id,
          team: shooter.team,
          id: g.projectiles.length + 1,
          weapon: "serviceRifle",
          weaponId: w.name,
          x: 0,
          y: 1.08,
          z: 1,
          vx: 0,
          vy: 0,
          vz: -192,
          remaining: 60,
          bornAt: 0,
          origin: { x: 0, y: 1.08, z: 12 },
        });
        g.step(idle());
      };
      fire();
      if (byBot) {
        expect(target.hp).toBe(soldierHealth - 80);
        fire();
      }
      expect(target.hp).toBe(0);
    }
  },
);

it("applies pistol falloff on a projectile beyond the old 25 metre limit", () => {
  const { g, shooter, target } = weaponRange();
  Object.assign(shooter, { x: 0, z: 22 });
  Object.assign(target, { x: 0, z: -20 });
  shooter.faction = "british";
  equipLoadout(shooter, "rifleman");
  switchWeapon(shooter, "sidearm", 0);
  // Sights up before the shot, so the round is not spread from the hip.
  for (let i = 0; i < 10; i++) g.step({ ...idle(), firstPerson: true, aim: true, pitch: -0.009 });
  g.step({ ...idle(), fire: true, firstPerson: true, aim: true, pitch: -0.009 });
  const origin = g.projectiles[0].origin!;
  expect(g.projectiles[0].remaining).toBeGreaterThan(50);
  for (let i = 0; i < 30 && target.hp === soldierHealth; i++) g.step(idle());
  const weapon = weaponStats.find((w) => w.id === "webley")!;
  const impact = g.events.find((e) => e.type === "impact" && e.hit);
  expect(impact).toBeDefined();
  if (impact?.type !== "impact") throw Error("Expected a pistol impact");
  const travel = Math.hypot(impact.at.x - origin.x, impact.at.y - origin.y, impact.at.z - origin.z);
  expect(travel).toBeGreaterThan(25);
  expect(target.hp).toBeCloseTo(soldierHealth - damageAt(weapon, "chest", travel));
});

it("makes each carbine its rifle worked faster, with the same hit up close and less at range", () => {
  const carbines = weaponStats.filter((w) => w.role === "carbine");
  expect(carbines.map((w) => w.faction).sort()).toEqual(["french", "german"]);
  for (const carbine of carbines) {
    const rifle = weaponStats.find((w) => w.faction === carbine.faction && w.role === "rifle")!;
    expect(carbine.round).toBe(rifle.round);
    expect(carbine.magazine).toBe(rifle.magazine);
    expect(carbine.damage).toEqual(rifle.damage);
    // Quicker between shots, so two hits to the stomach land sooner in a corridor.
    expect(shotInterval(carbine)).toBeLessThan(shotInterval(rifle));
    expect(timeToKill(carbine, "stomach", 5)).toBeLessThan(timeToKill(rifle, "stomach", 5) - 0.15);
    expect(timeToKill(carbine, "stomach", 5)).toBeLessThan(0.9);
    // The short barrel keeps the infantry velocity but, past a room's length, gives up damage.
    expect(gameMuzzleVelocity(carbine)).toBe(gameMuzzleVelocity(rifle));
    for (const zone of hitZones) {
      expect(damageAt(carbine, zone.id, 20)).toBe(rifle.damage[zone.id]);
      expect(damageAt(carbine, zone.id, 70)).toBeLessThan(damageAt(rifle, zone.id, 70));
    }
    // One chest hit kills across a room, and it never takes more than two.
    expect(shotsToKill(carbine, "chest", 40)).toBe(1);
    expect(shotsToKill(carbine, "chest", 200)).toBe(2);
    expect(shotsToKill(carbine, "head", 200)).toBe(1);
  }
});

it("issues carbines to riflemen in Fort Vaux and rifles everywhere else", () => {
  expect(kitFor(fortVauxMap)).toBe("carbine");
  expect(kitFor(trenchMap)).toBe("service");
  expect(kitFor(testYard)).toBe("trainer");
  expect(riflemanWeapon("french", "carbine")).toBe("Berthier Mle 1892 M16");
  expect(riflemanWeapon("german", "carbine")).toBe("Karabiner 98AZ");
  // An army without a carbine keeps its rifle.
  expect(riflemanWeapon("british", "carbine")).toBe("SMLE Mk III");
  expect(riflemanWeapon("french", "service")).toBe("Berthier Mle 1916");
  const fort = new Game(new WorldCollision(fortVauxMap), true, 600, 12345, undefined, {
    wounds: false,
    map: fortVauxMap,
    humanPlayerIds: [],
  });
  const riflemen = fort.players.filter((p) => p.weapon === "serviceRifle" && p.loadout !== "marksman");
  for (const team of ["blue", "red"]) expect(riflemen.filter((p) => p.team === team).length).toBeGreaterThan(6);
  for (const p of riflemen)
    expect(p.weaponId, `${p.team} ${p.loadout}`).toBe(p.team === "blue" ? "Berthier Mle 1892 M16" : "Karabiner 98AZ");
  // Marksmen, for the open roof, keep their scoped rifles.
  expect(fort.players.some((p) => p.weaponId === "Scoped Lebel")).toBe(true);
  for (const p of fort.players) {
    if (carriesPistol(p.loadout!)) expect(p.inventory!.sidearm!.id).toBe(p.team === "blue" ? "Ruby" : "P08 Luger");
  }
  const trench = new Game(new WorldCollision(trenchMap), true, 600, 12345, undefined, {
    wounds: false,
    map: trenchMap,
    teamSize: 6,
    humanPlayerIds: [],
  });
  expect(trench.players.some((p) => /Mle 1892|98AZ/.test(p.weaponId ?? ""))).toBe(false);
  // A respawn in the fort reissues the carbine.
  const p = fort.players[0];
  fort.respawn(p);
  expect(p.weaponId).toBe("Berthier Mle 1892 M16");
});
