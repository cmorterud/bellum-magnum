import { expect, it } from "vitest";
import { loadCoopBattle } from "./maps";
import { coopSetup, readClientMessage } from "./protocol";
import { CoopRoom } from "./room";

it("settles a co-op mode to what the battlefield plays", async () => {
  expect((await loadCoopBattle("trenches", "domination")).mode).toBe("domination");
  expect((await loadCoopBattle("trenches", "domination")).map.offensive).toBeUndefined();
  expect((await loadCoopBattle("night-raid", "ctf")).map.scoring).toBe("ctf");
  // No capture the flag layout at Gallipoli, nothing but domination at Fort Vaux.
  expect((await loadCoopBattle("gallipoli", "ctf")).mode).toBe("map");
  expect((await loadCoopBattle("fort-vaux", "domination")).mode).toBe("map");
});

it("reads the mode from a join, the battlefield's own when missing or unknown", () => {
  const join = (setup: object) =>
    readClientMessage(JSON.stringify({ type: "join", version: 22, mapRevision: "x", kit: "rifleman", setup }));
  expect(join({ map: "verdun", mode: "ctf" })).toMatchObject({ setup: { mode: "ctf" } });
  expect(join({ map: "verdun" })).toMatchObject({ setup: { mode: "map" } });
  expect(join({ map: "verdun", mode: "royale" })).toMatchObject({ setup: { mode: "map" } });
});

it("sends capture the flag's flags to every screen, without the bots' orders", async () => {
  const { map } = await loadCoopBattle("night-raid", "ctf");
  const room = new CoopRoom(["rifleman"], 60, coopSetup("night-raid", false, false, "blue", "regular", "ctf"), map);
  for (let i = 0; i < 60; i++) room.step(0);
  const snapshot = room.snapshot();
  expect(snapshot.ctf?.flags).toHaveLength(6);
  expect(snapshot.ctf?.roles).toEqual({});
  expect(snapshot.setup.mode).toBe("ctf");
}, 60_000);
