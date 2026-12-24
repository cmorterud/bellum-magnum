import { expect, it, vi } from "vitest";
import { WorldCollision } from "../collision-world";
import { idle } from "../command";
import { holdRules, waveMen } from "../hold-line";
import { duskAt, nightfall, twistsOf } from "../hold-waves";
import { Game } from "../simulation";
import { applyCoopSnapshot } from "./client";
import { loadCoopBattle } from "./maps";
import { coopSetup, coopTickRate, readClientMessage } from "./protocol";
import { CoopRoom } from "./room";

// Played here though players can't pick it now (src/hold-offered.ts).
vi.mock("../hold-offered", async (real) => ({ ...(await real<typeof import("../hold-offered")>()), holdOffered: true }));

const squad = async (seats: number, seconds?: number) => {
  const { map, mode } = await loadCoopBattle("trenches", "hold");
  expect(mode).toBe("hold");
  const setup = coopSetup("trenches", true, true, "blue", "regular", "hold", true);
  return new CoopRoom(
    Array.from({ length: seats }, () => "rifleman" as const),
    seconds,
    setup,
    map,
  );
};
const step = (room: CoopRoom, ticks: number) => {
  for (let i = 0; i < ticks; i++) room.step((room.game.tick * 1000) / coopTickRate);
};

it("puts the whole squad on the side that holds, whatever was asked for", async () => {
  // Ypres is held by the Germans: a squad that asked for Britain, split, plays them together.
  const room = await squad(4);
  expect(room.setup).toMatchObject({ side: "red", mode: "hold" });
  expect(room.setup.versus).toBeUndefined();
  expect([0, 1, 2, 3].map((seat) => room.game.players[seat].team)).toEqual(["red", "red", "red", "red"]);
  expect(room.game.players.filter((p) => p.team === "red")).toHaveLength(holdRules.defenders);
  const asked = readClientMessage(
    JSON.stringify({
      type: "join",
      version: 1,
      mapRevision: "x",
      kit: "rifleman",
      setup: { map: "trenches", side: "blue", mode: "hold", versus: true },
    }),
  );
  expect(asked).toMatchObject({ setup: { side: "red", mode: "hold" } });
}, 60_000);

it("waits for every player to call the wave, then sends the same battle to every page", async () => {
  const room = await squad(2),
    g = room.game;
  step(room, 5);
  expect(g.hold).toMatchObject({ phase: "build", wave: 1 });
  const call = (seat: 0 | 1, sequence: number) =>
    room.input(seat, { type: "input", sequence, command: { ...idle(), callWave: true } }, (g.tick * 1000) / coopTickRate);
  call(0, 1);
  step(room, 3);
  expect(g.hold).toMatchObject({ phase: "build", ready: [0] });
  call(1, 1);
  step(room, 3);
  expect(g.hold).toMatchObject({ phase: "wave", men: waveMen(1, 2) });
  // A night wave: the page works its dark out from what it is sent.
  const night = Array.from({ length: g.hold!.waves }, (_, i) => i + 1).find((w) => twistsOf(g.map, w).includes("night"))!;
  Object.assign(g.hold!, { wave: night, phase: "build", until: g.tick + 1 });
  step(room, 3);
  const { map } = await loadCoopBattle("trenches", "hold"),
    page = new Game(new WorldCollision(map), true, 1800, 12345, undefined, { map, humanPlayerIds: [0, 1] });
  applyCoopSnapshot(page, JSON.parse(JSON.stringify(room.snapshot())), room.localSnapshot(0));
  expect(page.hold).toMatchObject({ wave: night, phase: "wave" });
  expect(nightfall(page)).toBe(true);
  expect(duskAt(page, page.tick)).toBe(1);
}, 60_000);

it("runs past the length of any other round", async () => {
  const { map } = await loadCoopBattle("spring-offensive", "hold"),
    room = new CoopRoom(["rifleman"], undefined, coopSetup("spring-offensive", true, false, "red", "regular", "hold"), map);
  room.game.tick = 30 * 60 * coopTickRate;
  step(room, 2);
  expect(room.game.phase).toBe("playing");
}, 60_000);
