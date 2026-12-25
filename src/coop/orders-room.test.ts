import { expect, it } from "vitest";
import { WorldCollision } from "../collision-world";
import { ordersRules } from "../orders";
import { Game } from "../simulation";
import { applyCoopSnapshot } from "./client";
import { loadCoopBattle } from "./maps";
import { coopSetup, coopTickRate, readCoopMode } from "./protocol";
import { CoopRoom } from "./room";

it("plays Changing Orders in a room and sends every page the order being fought", async () => {
  expect(readCoopMode("orders")).toBe("orders");
  const { map, mode } = await loadCoopBattle("spring-offensive", "orders");
  expect(mode).toBe("orders");
  const room = new CoopRoom(
      ["rifleman", "rifleman"],
      undefined,
      coopSetup("spring-offensive", true, false, "blue", "regular", "orders"),
      map,
    ),
    g = room.game;
  const step = (ticks: number) => {
    for (let i = 0; i < ticks; i++) room.step((g.tick * 1000) / coopTickRate);
  };
  step(4);
  expect(g.orders).toMatchObject({ index: 0, kind: "hold" });
  g.orders!.held.blue = ordersRules.holdTicks;
  Object.assign(g.sectors[g.orders!.flag], { owner: "blue", control: 1 });
  g.orders!.opensAt = 0;
  step(4);
  expect(g.orders).toMatchObject({ index: 1, attacker: "blue" });
  const page = new Game(new WorldCollision(map), true, 1800, 12345, undefined, { map, humanPlayerIds: [0, 1] });
  applyCoopSnapshot(page, JSON.parse(JSON.stringify(room.snapshot())), room.localSnapshot(0));
  expect(page.orders).toMatchObject({ index: 1, kind: "raid", attacker: "blue", won: ["blue"] });
  expect(page.scores).toEqual({ blue: 1, red: 0 });
}, 60_000);

it("plays a battlefield's own mode where Changing Orders isn't laid out", async () => {
  expect((await loadCoopBattle("railhead", "orders")).mode).toBe("map");
}, 60_000);
