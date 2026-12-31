import { expect, it } from "vitest";
import { WorldCollision } from "../collision-world";
import { artilleryExplosionProfile, grenadeExplosionProfile, type DestructionChange } from "../destruction";
import type { Event } from "../sim-types";
import { Game } from "../simulation";
import { presetPanel } from "../wall-presets";
import { applyCoopDestruction } from "./client";
import { loadCoopBattle } from "./maps";
import {
  battleSetup,
  coopSetup,
  coopTickRate,
  readClientMessage,
  readChange,
  wireChange,
  type CoopSetup,
  type WireChange,
} from "./protocol";
import { CoopRoom } from "./room";

const squad = coopSetup("spring-offensive", false, false, "blue", "regular", "map", false, true);

it("breaks walls in ways made ahead only where the squad's own room says so", () => {
  const join = (setup: unknown) => {
    const message = readClientMessage(JSON.stringify({ type: "next", round: 1, setup })) as { setup?: CoopSetup } | undefined;
    return message?.setup?.presetWalls;
  };
  expect(squad.presetWalls).toBe(true);
  expect(join(squad)).toBe(true);
  expect(join(coopSetup("spring-offensive", false, false))).toBeUndefined();
  // Whatever a page asks of a public battle.
  expect(join({ ...battleSetup("spring-offensive"), presetWalls: true })).toBeUndefined();
});

it("leaves the same walls on every page of a room, and on one that joins late", async () => {
  const { map } = await loadCoopBattle("spring-offensive", "map"),
    room = new CoopRoom(["rifleman", "rifleman"], undefined, squad, map),
    g = room.game,
    page = () => new Game(new WorldCollision(map), true, 1800, 12345, undefined, { map, humanPlayerIds: [0, 1], presetWalls: true }),
    live = page(),
    late = page(),
    changesIn = (events: readonly Event[]) => events.flatMap((e) => (e.type === "destruction" ? [e.change] : [])),
    sent = (changes: DestructionChange[]) => (JSON.parse(JSON.stringify(changes.map(wireChange))) as WireChange[]).map(readChange);
  for (const p of g.players) Object.assign(p, { hp: 0, respawnAt: 1e9 });
  const walls = Object.values(g.map.destruction!.objects)
    .map((o) => o.original)
    .filter(presetPanel);
  // Grenades and shells along the houses, one a tick.
  for (let i = 0; i < 90; i++) {
    const b = walls[(i * 37) % walls.length],
      shell = i % 3 === 0,
      off = shell ? 0.3 : 0.35,
      out = (b.architecture!.exterior ?? 1) * (Math.min(b.w, b.d) / 2 + off),
      alongX = b.w > b.d,
      before = g.events.length;
    g.explode(
      { x: b.x + (alongX ? 0.2 : out), y: b.baseY! + b.h / 2, z: b.z + (alongX ? out : 0.2) },
      -1,
      null,
      shell ? artilleryExplosionProfile : grenadeExplosionProfile,
    );
    // Set off between two steps, so the room is told of it here.
    const blown = changesIn(g.events.slice(before));
    blown.forEach((change) => room.remember(change));
    room.step((g.tick * 1000) / coopTickRate);
    expect(applyCoopDestruction(live, sent([...blown, ...changesIn(room.takeEvents())]))).toBe(true);
  }
  expect(applyCoopDestruction(late, room.history().map(readChange))).toBe(true);
  const left = (game: Game) =>
      game.map.boxes
        .filter((b) => b.architecture?.preset)
        .map((b) => JSON.stringify([b.id, b.x, b.z, b.w, b.d, b.h, b.baseY, b.architecture!.preset]))
        .sort(),
    server = left(g);
  expect(server.length).toBeGreaterThan(60);
  for (const kind of ["wood", "masonry"]) expect(g.map.boxes.some((b) => b.kind === kind && b.architecture?.preset)).toBe(true);
  for (const part of ["pier", "sill"]) expect(server.some((s) => s.includes(`"part":"${part}"`))).toBe(true);
  expect(left(live)).toEqual(server);
  expect(left(late)).toEqual(server);
  expect(live.map.destruction!.breaches).toEqual(g.map.destruction!.breaches);
}, 60_000);
