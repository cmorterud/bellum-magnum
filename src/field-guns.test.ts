import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import type { Event } from "./sim-types";
import { idle, type Command } from "./command";
import { ypresMap } from "./ypres-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { verdunOffensiveMap } from "./verdun-map";
import { deployTank, tankRules, toWorld } from "./tanks";
import { fieldGunArmour, fieldGunRules, fieldGunSpecs } from "./field-gun-stats";
import {
  fieldGunSeat,
  fieldGunSites,
  findFieldGunSites,
  fieldGunView,
  fieldGuns,
  loaderPlace,
  rayShields,
  type FieldGun,
} from "./field-guns";
import { bodyBlocked, groundHeight } from "./map";
import { botFieldGunRules } from "./bot-field-gun";
import { mountedGun, nearbyGun } from "./emplacements";

function scene(map = ypresMap, tanks = true) {
  const g = new Game(new WorldCollision(map), true, 30 * 600, 12345, undefined, {
    map,
    teamSize: 4,
    ambientArtillery: false,
    tanks,
    zeroHour: false,
  });
  g.artillery.enabled = false;
  g.commandOverride = () => idle();
  for (const p of g.players) p.protectedUntil = 0;
  return g;
}
const commands = new Map<number, Partial<Command>>();
function drive(g: Game) {
  g.commandOverride = (_g, p) => ({ ...idle(), yaw: p.yaw, pitch: p.pitch, ...(commands.get(p.id) ?? {}) });
}
function run(g: Game, ticks: number) {
  const events: Event[] = [];
  for (let i = 0; i < ticks && g.phase === "playing"; i++) {
    g.step(idle());
    events.push(...g.events);
  }
  return events;
}
// A soldier of the gun's side set down at its layer's seat and mounted.
function man(g: Game, gun: FieldGun) {
  const p = g.players.find((q) => q.team === gun.team && q.tank === undefined && q.id !== 0)!;
  Object.assign(p, gun.seat, { vx: 0, vz: 0 });
  drive(g);
  commands.set(p.id, { interact: true });
  run(g, 1);
  commands.set(p.id, {});
  return p;
}

describe("field guns", () => {
  it("digs in two of each side's own field gun on both tank maps, only with tanks on", () => {
    for (const map of [ypresMap, springOffensiveMap]) {
      const guns = [...fieldGuns(scene(map))];
      expect(guns).toHaveLength(4);
      expect(guns.filter((g) => g.team === "blue")).toHaveLength(2);
      expect(new Set(guns.map((g) => g.weaponId))).toEqual(new Set([fieldGunSpecs.qf18.name, fieldGunSpecs.fk96.name]));
      for (const gun of guns) {
        // On its own side of the other side's guns, well apart, facing the enemy.
        const own = map.spawn[gun.team],
          enemy = map.spawn[gun.team === "blue" ? "red" : "blue"];
        for (const other of guns.filter((o) => o.team !== gun.team))
          expect((other.at.x - gun.at.x) * Math.sign(enemy.x - own.x)).toBeGreaterThan(60);
        expect(Math.sign(Math.sin(gun.baseYaw))).toBe(Math.sign(enemy.x - own.x));
        expect(Math.abs(gun.at.y - groundHeight(gun.at.x, gun.at.z, map))).toBeLessThan(0.05);
      }
    }
    expect([...fieldGuns(scene(ypresMap, false))]).toHaveLength(0);
    expect([...fieldGuns(scene(verdunOffensiveMap, true))]).toHaveLength(0);
  });

  it("finds the same sites every time, from the map alone", () => {
    const a = [...fieldGuns(scene())].map((g) => ({ x: g.at.x, z: g.at.z }));
    const b = [...fieldGuns(scene())].map((g) => ({ x: g.at.x, z: g.at.z }));
    expect(a).toEqual(b);
    expect(fieldGunSites(ypresMap, (p, q) => new WorldCollision(ypresMap).ray(p, q))).toHaveLength(4);
  });
  it("are looked for once a map, a little at a time, however many battles are fought on it", () => {
    const map = { ...ypresMap },
      world = new WorldCollision(map),
      steps = [...findFieldGunSites(map, (p, q) => world.ray(p, q), map)];
    expect(steps.length).toBeGreaterThan(20);
    const unasked = () => {
      throw Error("looked again");
    };
    expect(fieldGunSites({ ...map }, unasked, map)).toEqual(fieldGunSites(ypresMap, (p, q) => world.ray(p, q)));
  });

  it("is manned with Interact at the seat, and a bot's crew turns it slowly", () => {
    const g = scene();
    const gun = [...fieldGuns(g)][0];
    const p = man(g, gun);
    expect(mountedGun(g, p)).toBe(gun);
    expect(gun.operator).toBe(p.id);
    // Asked for a quarter turn, it gets the handwheels' pace a tick.
    commands.set(p.id, { yaw: gun.baseYaw + 1.5, pitch: 0.5 });
    run(g, 1);
    expect(gun.yaw - gun.baseYaw).toBeCloseTo(fieldGunRules.botRate.yaw, 5);
    run(g, 200);
    expect(gun.yaw - gun.baseYaw).toBeCloseTo(1.5, 5);
    expect(gun.pitch).toBeCloseTo(fieldGunRules.pitchMax, 5);
    // The layer goes round with the trail.
    expect(p.x).toBeCloseTo(fieldGunSeat(gun).x, 5);
    commands.set(p.id, { interact: true });
    run(g, 1);
    expect(gun.operator).toBeUndefined();
  });

  it("turns right round for a player in a second and a half, with clear level ground for him all the way", () => {
    for (const map of [ypresMap, springOffensiveMap]) {
      const g = scene(map);
      const order = (command: Partial<Command>, ticks = 1) => {
        for (let i = 0; i < ticks; i++) g.step({ ...idle(), ...command });
      };
      for (const gun of fieldGuns(g)) {
        const p = g.players[0];
        Object.assign(p, gun.seat, { vx: 0, vz: 0, team: gun.team });
        order({ yaw: gun.yaw, interact: true });
        expect(gun.operator).toBe(0);
        order({ yaw: gun.baseYaw + Math.PI - 0.01 }, 46);
        expect(Math.cos(gun.yaw - gun.baseYaw - Math.PI)).toBeGreaterThan(0.999);
        order({ yaw: gun.yaw, interact: true });
        expect(gun.operator).toBeUndefined();
        order({});
        for (let a = 0; a < 24; a++) {
          const seat = fieldGunSeat({ at: gun.at, yaw: (a / 24) * Math.PI * 2 });
          expect(bodyBlocked(seat.x, seat.z, seat.y, 0.3, map, 1.42)).toBe(false);
          expect(Math.abs(groundHeight(seat.x, seat.z, map) - seat.y)).toBeLessThan(botFieldGunRules.seatLevel);
        }
      }
    }
  });

  it("can be turned on its owners by an enemy who reaches the seat", () => {
    const g = scene();
    const gun = [...fieldGuns(g)].find((f) => f.team === "red")!;
    const p = g.players.find((q) => q.team === "blue" && q.id !== 0)!;
    Object.assign(p, gun.seat);
    expect(nearbyGun(g, p)).toBe(gun);
    drive(g);
    commands.set(p.id, { interact: true });
    run(g, 1);
    expect(gun.operator).toBe(p.id);
    expect(gun.team).toBe("blue");
  });

  it("puts armour-piercing shot through a tank: two immobilise it, three knock it out", () => {
    const g = scene();
    const gun = [...fieldGuns(g)].find((f) => f.team === "blue")!;
    g.tanks.list.length = 0;
    const at = toWorld({ x: gun.at.x, z: gun.at.z, yaw: gun.baseYaw }, 45, 0);
    const tank = deployTank(g, "red", at, gun.baseYaw + Math.PI / 2);
    tank.state = "stalled";
    tank.until = Infinity;
    const p = man(g, gun);
    const view = fieldGunView(gun);
    const pitch = Math.atan2(tank.y + 1.2 - view.eye.y, 45);
    commands.set(p.id, { yaw: gun.baseYaw, pitch, fire: true });
    const events: Event[] = [];
    for (let i = 0; i < 3; i++) {
      gun.reloadAt = 0;
      gun.ammo = 1;
      gun.field.loaded = "ap";
      events.push(...run(g, 12));
    }
    const pierced = events.filter((e) => e.type === "tank" && e.phase === "pierced");
    expect(pierced).toHaveLength(3);
    expect(events.some((e) => e.type === "tank" && e.phase === "immobilized")).toBe(true);
    expect(tank.state).toBe("wreck");
    expect(events.filter((e) => e.type === "fieldGun" && e.phase === "fire")).toHaveLength(3);
    expect(fieldGunArmour.hull * 2).toBeGreaterThan(tankRules.hp * (1 - tankRules.immobilizedBelow));
    expect(fieldGunArmour.hull * 2).toBeLessThan(tankRules.hp);
  });

  it("reloads after each round, faster with a loader at the gun", () => {
    const g = scene();
    const gun = [...fieldGuns(g)].find((f) => f.team === "blue")!;
    const p = man(g, gun);
    commands.set(p.id, { fire: true, pitch: 0.05 });
    run(g, 1);
    expect(gun.ammo).toBe(0);
    const alone = gun.reloadAt - g.tick;
    expect(alone).toBeGreaterThan(fieldGunSpecs.qf18.reloadTicks - 3);
    commands.set(p.id, {});
    run(g, alone + 1);
    expect(gun.ammo).toBe(1);
    commands.set(p.id, { fire: true, pitch: 0.05 });
    // A comrade steps up to the loader's place for the next.
    const loader = g.players.find((q) => q.team === gun.team && q !== p && q.id !== 0 && q.tank === undefined)!;
    Object.assign(loader, loaderPlace(gun), { vx: 0, vz: 0 });
    run(g, 1);
    expect(gun.reloadAt - g.tick).toBeLessThan(alone * 0.7);
    expect(gun.field.assisted).toBe(true);
  });

  it("switches rounds on a call for the other, unloading the wrong one", () => {
    const g = scene();
    const gun = [...fieldGuns(g)][0];
    const p = man(g, gun);
    expect(gun.field.loaded).toBe("ap");
    commands.set(p.id, { shell: "he" });
    run(g, 1);
    expect(gun.field.shell).toBe("he");
    expect(gun.ammo).toBe(0);
    commands.set(p.id, {});
    run(g, fieldGunSpecs[gun.field.model].reloadTicks + 2);
    expect(gun.field.loaded).toBe("he");
  });

  it("bursts high explosive among soldiers", () => {
    const g = scene();
    const gun = [...fieldGuns(g)].find((f) => f.team === "blue")!;
    const p = man(g, gun);
    commands.set(p.id, { shell: "he" });
    run(g, fieldGunSpecs.qf18.reloadTicks + 3);
    const laid = { yaw: gun.baseYaw, pitch: -0.02 };
    commands.set(p.id, laid);
    run(g, 10);
    commands.set(p.id, { ...laid, fire: true });
    const first = run(g, 20).find((e) => e.type === "grenadeExplosion");
    expect(first).toBeDefined();
    commands.set(p.id, laid);
    run(g, fieldGunSpecs.qf18.reloadTicks);
    // A man where the last round burst takes the next.
    const victim = g.players.find((q) => q.team === "red" && q.hp > 0 && q.tank === undefined)!;
    const at = first!.type === "grenadeExplosion" ? first!.at : gun.at;
    Object.assign(victim, {
      x: at.x + 1.5,
      z: at.z,
      y: groundHeight(at.x + 1.5, at.z, g.map),
      vx: 0,
      vz: 0,
      fall: null,
      protectedUntil: 0,
    });
    commands.set(p.id, { ...laid, fire: true });
    const events: Event[] = [];
    for (let i = 0; i < 6; i++) events.push(...run(g, 1));
    expect(events.some((e) => e.type === "grenadeExplosion" && e.hits.some((h) => h.target === victim.id))).toBe(true);
  });

  it("stops rifle rounds on its shield", () => {
    const g = scene();
    const gun = [...fieldGuns(g)][0];
    const front = { x: gun.at.x + Math.sin(gun.yaw) * 20, y: gun.at.y + 1, z: gun.at.z - Math.cos(gun.yaw) * 20 };
    const seat = { ...gun.seat, y: gun.seat.y + 1 };
    expect(rayShields(g, front, seat).t).toBeLessThan(1);
    expect(rayShields(g, front, seat).gun).toBe(gun);
    // From behind, the layer is open.
    const back = { x: gun.at.x - Math.sin(gun.yaw) * 20, y: gun.at.y + 1, z: gun.at.z + Math.cos(gun.yaw) * 20 };
    expect(rayShields(g, back, seat).t).toBe(1);
  });

  it("is knocked out by heavy blasts and put right later, back with its own side", () => {
    const g = scene();
    const gun = [...fieldGuns(g)][0];
    const p = man(g, gun);
    for (let i = 0; i < 4 && gun.field.downUntil === undefined; i++)
      g.explode({ ...gun.at, y: gun.at.y + 0.9 }, -1, gun.team === "blue" ? "red" : "blue", {
        kind: "artillery",
        radius: 9,
        damage: 160,
        structuralRadius: 5,
        structuralDamage: 200,
        craterRadius: 0,
        craterDepth: 0,
        terrainReach: 0,
      });
    expect(gun.field.downUntil).toBeDefined();
    expect(gun.operator).toBeUndefined();
    expect(p.mountedGun).toBeUndefined();
    expect(nearbyGun(g, Object.assign(p, gun.seat))).toBeUndefined();
    run(g, fieldGunRules.restoreTicks + 1);
    expect(gun.field.downUntil).toBeUndefined();
    expect(gun.hp).toBe(fieldGunRules.durability);
  });

  it("is crewed by a rifleman bot who lays it on an enemy tank and knocks it out", () => {
    const g = new Game(new WorldCollision(ypresMap), true, 30 * 600, 7, undefined, {
      map: ypresMap,
      teamSize: 16,
      ambientArtillery: false,
      tanks: true,
      zeroHour: false,
    });
    g.artillery.enabled = false;
    const gun = [...fieldGuns(g)].find((f) => f.team === "blue")!;
    g.tanks.list.length = 0;
    const tank = deployTank(g, "red", toWorld({ x: gun.at.x, z: gun.at.z, yaw: gun.baseYaw }, 70, 8), gun.baseYaw + Math.PI / 2);
    tank.state = "stalled";
    tank.until = Infinity;
    const events: Event[] = [];
    // The third shell in two trials of three. In the third the layer lost sight of it and took 49 s.
    for (let i = 0; i < 30 * 60 && (tank.state as string) !== "wreck"; i++) {
      g.step(idle());
      events.push(...g.events);
    }
    expect(gun.operator).toBeDefined();
    expect(g.players[gun.operator!].loadout).toBe("rifleman");
    expect(events.some((e) => e.type === "fieldGun" && e.phase === "fire" && e.shell === "ap")).toBe(true);
    expect(tank.state).toBe("wreck");
    // Up to a minute of battle: 3 to 5 s on GitHub's machines.
  }, 30_000);
});
