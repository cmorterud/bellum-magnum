// The gunner's ammunition box and the sapper's wire cutters and charges
// (src/ammo-box.ts, src/sapper.ts).
import { expect, test } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { industrialMap, groundHeight, inWire, type MapDefinition } from "./map";
import { equipLoadout, type Loadout } from "./loadouts";
import { ammoBoxRules } from "./ammo-box";
import { chargeExplosionProfile, sapperBotCommand, sapperRules } from "./sapper";
import { grenadeExplosionProfile } from "./destruction";
import { weaponProfile } from "./weapons";
import { careHud } from "./downed-hud";
import type { Event } from "./sim-types";
import { explodeGrenade } from "./sim/explosives";

const map: MapDefinition = {
  ...industrialMap,
  scoring: "eliminations",
  boxes: [],
  spawn: { blue: { x: 0, z: 0 }, red: { x: 300, z: 300 } },
  wireBelts: [
    { id: "belt-a", team: "red", x: 0, z: -3, w: 4, d: 1 },
    { id: "belt-b", team: "red", x: 8, z: -3, w: 4, d: 1 },
  ],
};
function scene(loadouts: Loadout[]) {
  const world = new WorldCollision(map);
  const g = new Game(world, true, 6000, 12345, undefined, {
    wounds: false,
    map,
    teamSize: 4,
    humanPlayerIds: [0],
  });
  g.botSettings.engagementRange = 0;
  // Everyone stands still unless a test hands the bots back.
  g.commandOverride = () => idle();
  const blue = g.players.filter((p) => p.team === "blue");
  for (const [i, p] of blue.entries()) {
    equipLoadout(p, loadouts[i] ?? "rifleman", "service");
    Object.assign(p, { x: i * 30, z: 0, y: groundHeight(i * 30, 0, map), protectedUntil: 0 });
  }
  // Nobody else near: the red side waits far off.
  for (const p of g.players.filter((q) => q.team === "red")) Object.assign(p, { x: 300, z: 300 });
  return { g, blue };
}

test("a gunner's box hands comrades within 8 m a magazine every 3 s and a grenade every 30 s; out of reach, nothing", () => {
  const { g, blue } = scene(["rifleman", "support", "rifleman"]);
  const [near, gunner, far] = blue;
  Object.assign(near, { x: gunner.x + 5, z: 0 });
  near.reserve = 0;
  near.grenades = 1;
  far.reserve = 0;
  const events: Event[] = [];
  for (let i = 0; i < ammoBoxRules.everyTicks * 2 + 1; i++) {
    g.step(idle());
    events.push(...g.events);
  }
  const magazine = weaponProfile(near).magazine;
  expect(near.reserve).toBe(magazine * 2);
  expect(near.grenades).toBe(2);
  expect(far.reserve).toBe(0);
  const fed = events.filter((e) => e.type === "resupplied");
  expect(fed.length).toBe(2);
  expect(fed.every((e) => e.type === "resupplied" && e.actor === near.id && e.by === gunner.id)).toBe(true);
  // Never past what the weapon carries.
  near.reserve = weaponProfile(near).reserve;
  for (let i = 0; i < ammoBoxRules.everyTicks; i++) g.step(idle());
  expect(near.reserve).toBe(weaponProfile(near).reserve);
});

test("a sapper holding Interact at a wire belt cuts that length in 2 s, and the lane opens", () => {
  const { g, blue } = scene(["sapper"]);
  const sapper = blue[0];
  Object.assign(sapper, { x: 0, z: -1.8 });
  expect(inWire(0, -3, g.map, "blue")).toBe(true);
  expect(careHud(g, sapper, "F")).toContain("CUT WIRE");
  const events: Event[] = [];
  for (let i = 0; i < sapperRules.cutTicks - 1; i++) {
    g.step({ ...idle(), interact: true });
    events.push(...g.events);
  }
  expect(g.map.destruction?.wire?.["belt-a"]).toBeUndefined();
  expect(careHud(g, sapper, "F")).toContain("CUTTING WIRE");
  g.step({ ...idle(), interact: true });
  events.push(...g.events);
  expect(g.map.destruction?.wire?.["belt-a"]).toBe(true);
  expect(g.map.destruction?.wire?.["belt-b"]).toBeUndefined();
  expect(inWire(0, -3, g.map, "blue")).toBe(false);
  expect(events.some((e) => e.type === "wireCut" && e.wire === "belt-a")).toBe(true);
  // A rifleman can't.
  const { g: other, blue: riflemen } = scene(["rifleman"]);
  Object.assign(riflemen[0], { x: 0, z: -1.8 });
  for (let i = 0; i < sapperRules.cutTicks * 2; i++) other.step({ ...idle(), interact: true });
  expect(other.map.destruction?.wire?.["belt-a"]).toBeUndefined();
});

test("a bot sapper with nobody to shoot cuts the enemy wire in front of him", () => {
  const { g, blue } = scene(["rifleman", "sapper"]);
  const sapper = blue[1];
  g.commandOverride = undefined;
  Object.assign(sapper, { x: 8, z: -0.5, target: -1 });
  for (let i = 0; i < 200 && !g.map.destruction?.wire?.["belt-b"]; i++) g.step(idle());
  expect(g.map.destruction?.wire?.["belt-b"]).toBe(true);
  // Away from wire, he has no reason to stop.
  Object.assign(sapper, { x: 60, z: 40 });
  expect(sapperBotCommand(g, sapper, idle)).toBeNull();
});

test("a sapper's grenades are bundled charges: heavier on structures and wire than a grenade", () => {
  expect(chargeExplosionProfile.structuralDamage).toBeGreaterThan(grenadeExplosionProfile.structuralDamage * 2);
  expect(chargeExplosionProfile.wireReach!).toBeGreaterThan(Math.min(2.5, grenadeExplosionProfile.radius * 0.2) * 2);
  const { g, blue } = scene(["sapper"]);
  const sapper = blue[0];
  Object.assign(sapper, { x: 4, z: 6, yaw: 0, pitch: 0.3 });
  for (let i = 0; i < 40 && !g.grenades.length; i++) g.step({ ...idle(), yaw: 0, pitch: 0.3, grenade: i === 0 });
  expect(g.grenades[0]?.kind).toBe("charge");
  // Where it bursts among the wire it cuts both lengths beside it.
  const charge = { ...g.grenades[0], x: 4, y: groundHeight(4, -3, g.map) + 0.1, z: -3 };
  g.grenades = [];
  explodeGrenade(g, charge);
  expect(g.events.find((e) => e.type === "grenadeExplosion")).toMatchObject({ radius: chargeExplosionProfile.radius });
  expect(g.map.destruction?.wire?.["belt-a"]).toBe(true);
  expect(g.map.destruction?.wire?.["belt-b"]).toBe(true);
});
