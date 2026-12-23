import { expect, it, vi } from "vitest";
import { gallipoliMap } from "./gallipoli-map";
import { trenchMap } from "./trench-map";
import { groundHeight } from "./map";
import { factionGrenade, grenadeLook } from "./grenade-look";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";

vi.setConfig({ testTimeout: 120000 });

it("gives each army its own hand bomb", () => {
  expect(grenadeLook(gallipoliMap, "blue")).toMatchObject({ name: "Jam-tin bomb", shape: "tin" });
  expect(grenadeLook(gallipoliMap, "red")).toMatchObject({ name: "Cricket-ball bomb", shape: "ball" });
  expect(factionGrenade("british")).toMatchObject({ name: "Fragmentation grenade", shape: "egg" });
  expect(factionGrenade("french")).toMatchObject({ name: "Fragmentation grenade", shape: "pineapple" });
  expect(factionGrenade("german")).toMatchObject({ name: "Stick grenade", shape: "stick" });
  expect([grenadeLook(trenchMap, "blue").shape, grenadeLook(trenchMap, "red").shape].sort()).toEqual(["egg", "stick"]);
});

it("names a thrown bomb in the death report after its side's look", () => {
  const map = gallipoliMap;
  const g = new Game(new WorldCollision(map), true, 3600, 3, undefined, {
    wounds: false,
    map,
    humanPlayerIds: [],
    ambientArtillery: false,
    teamSize: 3,
  });
  g.commandOverride = () => idle();
  const thrower = g.players.find((p) => p.team === "blue")!,
    victim = g.players.find((p) => p.team === "red")!;
  const x = -60,
    z = 0,
    y = groundHeight(x, z, map);
  Object.assign(victim, { x, z, y, vx: 0, vz: 0, hp: 1, protectedUntil: 0 });
  g.grenades.push({
    id: 999,
    actor: thrower.id,
    team: "blue",
    x: x + 0.5,
    y: y + 0.2,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    bornAt: g.tick,
    explodeAt: g.tick + 1,
  });
  for (let i = 0; i < 3; i++) g.step(idle());
  expect(victim.lastDeath?.weapon).toBe("Jam-tin bomb");
});
