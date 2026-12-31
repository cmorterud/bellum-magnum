// A game stepping by half ticks (60 Hz, src/engine/tick.ts) must play as one
// stepping by whole ones: as far, as high, as fast a trigger, only sooner.
import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { equipLoadout } from "./loadouts";
import { loadCoopMap } from "./coop/maps";
import type { StepTicks } from "./engine/tick";
import type { Event } from "./sim-types";
import { Game } from "./simulation";

type Script = (tick: number, first: boolean) => Partial<Command>;
async function play(stepTicks: StepTicks, ticks: number, script: Script) {
  const map = await loadCoopMap("railhead");
  const g = new Game(new WorldCollision(map), true, 30 * 600, 7, undefined, { map, humanPlayerIds: [0], teamSize: 1, stepTicks });
  const [p, other] = g.players;
  Object.assign(other, { hp: 0, respawnAt: 1e9 });
  const from = { x: p.x, y: p.y, z: p.z },
    events: Event[] = [];
  let height = 0,
    last = -1;
  while (g.tick < ticks) {
    const tick = Math.floor(g.tick),
      first = tick !== last;
    last = tick;
    p.hp = 100;
    g.step({ ...idle(), ...script(tick, first) });
    height = Math.max(height, p.y - from.y);
    events.push(...g.events.filter((e) => "actor" in e && e.actor === 0));
  }
  return { g, p, walked: Math.hypot(p.x - from.x, p.z - from.z), height, events };
}
const both = async (ticks: number, script: Script) => [await play(1, ticks, script), await play(0.5, ticks, script)];
const timesOf = (events: Event[], type: Event["type"]) => events.filter((e) => e.type === type).map((e) => e.tick);

it.each([
  ["walking", 60, () => ({ z: -1 })],
  ["sprinting", 60, () => ({ z: -1, sprint: true })],
  ["hopping", 60, (tick, first) => ({ z: -1, mantle: tick === 20 && first })],
  ["sliding", 90, (tick) => ({ z: -1, sprint: tick < 30, crouch: tick >= 30 })],
] as [string, number, Script][])("covers the same ground %s", async (_name, ticks, script) => {
  const [whole, half] = await both(ticks, script);
  expect(half.walked).toBeGreaterThan(1);
  expect(Math.abs(half.walked - whole.walked)).toBeLessThan(0.1);
  expect(Math.abs(half.height - whole.height)).toBeLessThan(0.05);
});

it("fires as many rounds, no faster, and reloads in the same time", async () => {
  const [whole, half] = await both(260, (tick, first) => ({ aim: true, fire: tick < 150 && tick % 8 < 4, reload: tick === 160 && first }));
  const shots = [whole, half].map((r) => timesOf(r.events, "fire"));
  expect(shots[1].length).toBe(shots[0].length);
  expect(shots[1].length).toBeGreaterThan(2);
  shots[0].forEach((tick, i) => expect(Math.abs(tick - shots[1][i])).toBeLessThanOrEqual(1));
  expect(half.p.ammo).toBe(whole.p.ammo);
  expect(half.p.reserve).toBe(whole.p.reserve);
});

it("answers a press made on a half step that only a whole tick can", async () => {
  // Pressed for one step, between two whole ticks.
  const { g, p } = await play(0.5, 10, () => ({}));
  // A rifleman has no pistol to change to, a medic has.
  equipLoadout(p, "medic");
  const grenades = p.grenades,
    weapon = p.weaponId;
  expect(Number.isInteger(g.tick)).toBe(true);
  g.step({ ...idle(), equip: "sidearm" });
  expect(g.tick % 1).toBe(0.5);
  expect(p.weaponId).toBe(weapon);
  g.step(idle());
  expect(p.weaponId).not.toBe(weapon);
  for (let i = 0; i < 60; i++) g.step(idle());
  g.step({ ...idle(), grenade: true });
  for (let i = 0; i < 40; i++) g.step(idle());
  expect(p.grenades).toBe(grenades - 1);
});

it("moves only the players, rounds and grenades between whole ticks", async () => {
  const map = await loadCoopMap("railhead");
  const g = new Game(new WorldCollision(map), true, 30 * 600, 7, undefined, { map, humanPlayerIds: [0], stepTicks: 0.5 });
  const places = () => g.players.map((p) => [p.x, p.y, p.z].join());
  let bots = 0;
  for (let i = 0; i < 120; i++) {
    const before = places();
    g.step({ ...idle(), z: -1 });
    const moved = places().flatMap((at, id) => (at !== before[id] ? [id] : []));
    if (Number.isInteger(g.tick)) bots += moved.filter((id) => id !== 0).length;
    else expect(moved.filter((id) => id !== 0)).toEqual([]);
  }
  expect(g.tick).toBe(60);
  expect(bots).toBeGreaterThan(100);
});
