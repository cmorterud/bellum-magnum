import { expect, test } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { industrialMap, groundHeight, type MapDefinition } from "./map";
import { equipLoadout } from "./loadouts";
import { rifleGrenadeElevation, rifleGrenadeRules } from "./rifle-grenade";
import { eyeHeightOf } from "./crouch";
import type { Event } from "./sim-types";
import { fortVauxMap } from "./fort-vaux-map";
import { botCommand } from "./bot-brain";

const map: MapDefinition = {
  ...industrialMap,
  scoring: "eliminations",
  boxes: [],
  spawn: { blue: { x: 0, z: 0 }, red: { x: 300, z: 300 } },
};
function scene() {
  const world = new WorldCollision(map);
  const g = new Game({ ray: (a, b) => world.ray(a, b), move: (p) => p }, false, 6000, 12345, undefined, { wounds: false, map });
  g.botSettings.engagementRange = 0;
  const p = g.players[0];
  // Industrial issues its semi-automatic trainer; these riflemen carry the service rifle.
  equipLoadout(p, "rifleman", "service");
  Object.assign(p, { x: 0, z: 0, y: groundHeight(0, 0, map), protectedUntil: 0 });
  return g;
}
function burstAfter(g: Game, ticks: number, command = idle()) {
  const events: Event[] = [];
  for (let i = 0; i < ticks; i++) {
    g.step(command);
    events.push(...g.events);
    const burst = events.find((e) => e.type === "grenadeExplosion");
    if (burst) return burst;
  }
  return undefined;
}

test("a rifleman with the sights up fires a rifle grenade twice as far as a throw, and it bursts where it lands", () => {
  const g = scene(),
    p = g.players[0];
  expect(p.loadout).toBe("rifleman");
  expect(p.rifleGrenades).toBe(rifleGrenadeRules.perLife);
  const hand = p.grenades;
  // Raise the sights, then press the grenade key.
  for (let i = 0; i < 20; i++) g.step({ ...idle(), aim: true, yaw: Math.PI / 2, pitch: 0.5 });
  g.step({ ...idle(), aim: true, grenade: true, yaw: Math.PI / 2, pitch: 0.5 });
  expect(g.events.some((e) => e.type === "grenadeThrow" && e.launched)).toBe(true);
  expect(g.grenades[0]?.kind).toBe("rifle");
  expect(p.rifleGrenades).toBe(rifleGrenadeRules.perLife - 1);
  expect(p.grenades).toBe(hand);
  const burst = burstAfter(g, 200, { ...idle(), aim: true, yaw: Math.PI / 2, pitch: 0.5 });
  expect(burst?.type).toBe("grenadeExplosion");
  const at = burst!.type === "grenadeExplosion" ? burst!.at : { x: 0, y: 0, z: 0 };
  // On the ground, far beyond a hand throw (about 40 m at best).
  expect(at.x).toBeGreaterThan(50);
  expect(at.x).toBeLessThan(95);
});

test("without the sights up, or for another class, the grenade key throws by hand", () => {
  for (const kit of ["rifleman", "support"] as const) {
    const g = scene(),
      p = g.players[0];
    equipLoadout(p, kit, "service");
    Object.assign(p, { x: 0, z: 0, y: groundHeight(0, 0, map) });
    const aim = kit === "support";
    for (let i = 0; i < 20; i++) g.step({ ...idle(), aim, yaw: Math.PI / 2 });
    g.step({ ...idle(), aim, grenade: true, yaw: Math.PI / 2 });
    for (let i = 0; i < 8; i++) g.step({ ...idle(), aim, yaw: Math.PI / 2 });
    expect(g.grenades[0]?.kind, kit).toBeUndefined();
    expect(g.grenades).toHaveLength(1);
  }
});

test("the bots' firing angle drops a rifle grenade on a target out to 85 m", () => {
  for (const range of [30, 55, 80]) {
    const g = scene(),
      p = g.players[0];
    const rise = groundHeight(range, 0, map) - (p.y + eyeHeightOf(p));
    const elevation = rifleGrenadeElevation(range, rise)!;
    expect(elevation).not.toBeNull();
    const pitch = elevation - rifleGrenadeRules.lift;
    for (let i = 0; i < 20; i++) g.step({ ...idle(), aim: true, yaw: Math.PI / 2, pitch });
    g.step({ ...idle(), aim: true, grenade: true, yaw: Math.PI / 2, pitch });
    const burst = burstAfter(g, 300, { ...idle(), aim: true, yaw: Math.PI / 2, pitch });
    const at = burst?.type === "grenadeExplosion" ? burst.at : undefined;
    expect(at, `${range} m`).toBeDefined();
    // Within the burst's 7 m reach of the mark.
    expect(Math.abs(at!.x - range), `${range} m`).toBeLessThan(7);
  }
});

test("bots fire rifle grenades only along an open arc, never into a ceiling overhead", () => {
  // Fort Vaux's opening rush runs through roofed galleries: a round launched
  // there once struck the ceiling 1.5 m out and burst on its own squad.
  const g = new Game(new WorldCollision(fortVauxMap), true, 900, 12345, undefined, { map: fortVauxMap, teamSize: 12, humanPlayerIds: [] });
  const launched = new Map<string, { x: number; z: number }>();
  while (g.phase === "playing") {
    g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
    for (const e of g.events) {
      if (e.type === "grenadeThrow" && e.launched) launched.set(`${e.actor}:${e.grenade}`, e.from);
      if (e.type !== "grenadeExplosion") continue;
      const from = launched.get(`${e.actor}:${e.grenade}`);
      if (!from) continue;
      expect(Math.hypot(e.at.x - from.x, e.at.z - from.z), `rifle grenade at tick ${g.tick}`).toBeGreaterThan(
        rifleGrenadeRules.botMinRange / 2,
      );
    }
  }
}, 60000);
