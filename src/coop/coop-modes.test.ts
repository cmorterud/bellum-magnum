import { expect, it } from "vitest";
import { loadCoopBattle } from "./maps";
import { coopSetup, readClientMessage } from "./protocol";
import { CoopRoom } from "./room";

it("settles a co-op mode to what the battlefield plays", async () => {
  expect((await loadCoopBattle("trenches", "domination")).mode).toBe("domination");
  expect((await loadCoopBattle("trenches", "domination")).map.offensive).toBeUndefined();
  expect((await loadCoopBattle("st-eloi", "ctf")).map.scoring).toBe("ctf");
  // No capture the flag layout at Gallipoli or Fort Vaux.
  expect((await loadCoopBattle("gallipoli", "ctf")).mode).toBe("map");
  expect((await loadCoopBattle("fort-vaux", "ctf")).mode).toBe("map");
  expect((await loadCoopBattle("fort-vaux", "domination")).mode).toBe("domination");
});

it("reads the mode from a join, the battlefield's own when missing or unknown", () => {
  const join = (setup: object) =>
    readClientMessage(JSON.stringify({ type: "join", version: 22, mapRevision: "x", kit: "rifleman", setup }));
  expect(join({ map: "verdun", mode: "ctf" })).toMatchObject({ setup: { mode: "ctf" } });
  expect(join({ map: "verdun" })).toMatchObject({ setup: { mode: "map" } });
  expect(join({ map: "verdun", mode: "royale" })).toMatchObject({ setup: { mode: "map" } });
});

it("sends capture the flag's flags to every screen, without the bots' orders", async () => {
  const { map } = await loadCoopBattle("st-eloi", "ctf");
  const room = new CoopRoom(["rifleman"], 60, coopSetup("st-eloi", false, false, "blue", "regular", "ctf"), map);
  for (let i = 0; i < 60; i++) room.step(0);
  const snapshot = room.snapshot();
  expect(snapshot.ctf?.flags).toHaveLength(6);
  expect(snapshot.ctf?.roles).toEqual({});
  expect(snapshot.setup.mode).toBe("ctf");
}, 60_000);

it("sends a mission's goals to every screen, and keeps the crew's orders to itself", async () => {
  const { map, mode } = await loadCoopBattle("zeppelin", "mission");
  expect(mode).toBe("mission");
  const room = new CoopRoom(["rifleman", "medic"], 480, coopSetup("zeppelin", false, false, "red", "regular", "mission"), map);
  for (let i = 0; i < 60; i++) room.step(0);
  const { mission, players, setup } = JSON.parse(JSON.stringify(room.snapshot()));
  expect(setup).toMatchObject({ mode: "mission", side: "blue" });
  expect(mission.goals).toHaveLength(3);
  expect(mission.roles).toEqual({});
  expect(players.filter((p: { team: string; away?: boolean }) => p.team === "blue" && !p.away)).toHaveLength(2);
}, 60_000);
