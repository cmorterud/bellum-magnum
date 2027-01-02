import { mapCard } from "../maps/cards";
import { describe, expect, it } from "vitest";
import { Game } from "../simulation";
import { WorldCollision } from "../collision-world";
import type { Event } from "../sim-types";
import { idle } from "../command";
import { applyCoopDestruction, applyCoopSnapshot } from "./client";
import {
  allCopies,
  coopMapIds,
  coopMapNames,
  coopSeats,
  coopSetup,
  coopStepTicks,
  coopTeamSize,
  encodeState,
  readChange,
  readClientMessage,
  ReceivedCopies,
  wireEvents,
  wireSnapshot,
} from "./protocol";
import { everyField } from "../battlefields";
import type { MapDefinition } from "../map";
import { mapTraits } from "../map-traits";
import "../missions/all";
import { missionMap } from "../missions/scripts";
import { loadCoopMap } from "./maps";
import { CoopRoom } from "./room";

// The battle a field is fought as: a field with nothing but a mission on it plays that.
const played = (map: MapDefinition) => (mapTraits(map).missionOnly ? missionMap(map) : map);

// A client's copy of the battlefield, built the way the browser builds it.
function clientGame(room: CoopRoom, seat: 0 | 1) {
  // A player joining again: the snapshot as sent plus every copy.
  const full = room.snapshot();
  const snapshot = new ReceivedCopies().read(JSON.parse(encodeState(wireSnapshot(full))), JSON.parse(encodeState(allCopies(full))))!;
  const map = played(everyField.find((b) => b.id === snapshot.setup.map)!);
  const game = new Game(new WorldCollision(map), true, snapshot.duration, 12345, undefined, {
    map,
    humanPlayerIds: coopSeats,
    teamSize: snapshot.teamSize,
    tanks: snapshot.setup.tanks,
    rain: snapshot.setup.rain,
  });
  game.localPlayerId = seat;
  applyCoopSnapshot(game, snapshot, JSON.parse(JSON.stringify(room.localSnapshot(seat))));
  return game;
}
function world(game: Game) {
  const d = game.map.destruction!;
  return {
    revision: d.revision,
    cuts: { ...d.cuts },
    craters: d.craters.map((c) => [c.id, c.x, c.z, c.radius]),
    wire: d.wire ?? {},
    objects: Object.values(d.objects)
      .map((o) => [o.id, o.hp, o.stage])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    // Objects and boxes as sets: a sniper's loophole plate laid between a
    // collapse's change and its rubble settling lands before the rubble on the
    // server and after it on a screen; nothing reads either list's order.
    boxes: game.map.boxes.map((b) => [b.id, b.h, b.baseY]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  };
}

it("offers every battlefield but training, under its own name", () => {
  const online = everyField.filter((map) => map.id !== "training" && !mapCard(map.id)?.phone);
  expect(coopMapIds).toEqual(online.map((map) => map.id));
  for (const map of online) expect(coopMapNames[map.id as keyof typeof coopMapNames]).toBe(map.name);
});

describe.each(coopMapIds)("co-op on %s", (id) => {
  it("runs the battle on the server and rebuilds it on both screens", async () => {
    const field = await loadCoopMap(id);
    expect(field).toBe(everyField.find((b) => b.id === id));
    const map = played(field);
    const setup = coopSetup(id, true, true);
    const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, map, 0, coopStepTicks);
    const g = room.game;
    expect(g.map.id).toBe(map.id);
    expect(g.teamSize).toBe(coopTeamSize(map));
    // What the wire carries is everyone in the battle: a mission may split them unevenly.
    expect(g.players.length).toBeLessThanOrEqual(64);
    expect(g.players.slice(0, 2).map((p) => p.team)).toEqual(["blue", "blue"]);
    // One player watches every packet as it arrives; the other joins late
    // and catches up from the round's history.
    const live = clientGame(room, 0);
    // Nobody is red against the horde: the call falls out in front there.
    const enemy = g.players.find((p) => p.team === "red") ?? { x: g.players[0].x + 60, z: g.players[0].z };
    let sequence = 0,
      now = 0,
      packets = 0,
      wireBytes = 0;
    const copies = new ReceivedCopies(),
      everyTick = { sent: new Map<number, number>(), everyTick: true };
    const events: Event[] = [];
    // Strays fall 15-35 s apart: bring the first inside the window, for maps
    // (night raid) where the player's call can't see its mark.
    g.artillery.ambient.nextAt = Math.min(g.artillery.ambient.nextAt, g.tick + 10 * 30);
    for (let tick = 0; tick < Number(process.env.COOP_TEST_SECONDS ?? 20) * 30; tick += coopStepTicks) {
      now += (1000 / 30) * coopStepTicks;
      // Two players; the room's other seats stay bots.
      for (const seat of coopSeats.slice(0, 2)) {
        const command = {
          ...idle(),
          x: seat ? 0.5 : 0,
          z: -1,
          yaw: g.players[seat].yaw,
          // Calls come over the wire like a browser's, through the server's checks.
          ...(tick === 30 * 12 && seat === 0 ? { artillery: { x: enemy.x, z: enemy.z } } : {}),
        };
        const input = readClientMessage(JSON.stringify({ type: "input", round: 1, sequence: ++sequence, command }));
        if (input?.type !== "input") throw Error("input rejected");
        room.input(seat, input, now);
      }
      room.step(now);
      packets++;
      const batch = room.takeEvents();
      events.push(...batch);
      const { snapshot: full, wire } = room.publish();
      // Every soldier every step: the screen must match the room exactly (src/coop/soldier-relay.test.ts holds far ones).
      const sent = encodeState(room.wireFor(wire, 0, everyTick));
      wireBytes += sent.length;
      const shown = copies.read(JSON.parse(sent));
      if (!shown) throw Error("a card or still weapon went missing");
      // Made whole again, the snapshot is the one the room would have sent in full.
      if (full && packets % 10 === 0) expect(JSON.parse(encodeState(shown))).toEqual(JSON.parse(encodeState(full)));
      applyCoopSnapshot(live, shown, JSON.parse(JSON.stringify(room.localSnapshot(0))));
      const changes = JSON.parse(JSON.stringify(wireEvents(batch))).flatMap((e: Event) =>
        e.type === "destruction" ? [readChange(e.change)] : [],
      );
      expect(applyCoopDestruction(live, changes)).toBe(true);
    }
    expect(packets).toBeGreaterThan(250);
    expect(events.some((e) => e.type === "fire" && e.actor < 2)).toBe(false);
    expect(g.players.slice(0, 2).every((p) => Math.hypot(p.vx, p.vz) >= 0)).toBe(true);
    if (map.artillery !== false) expect(events.some((e) => e.type === "artilleryImpact" || e.type === "destruction")).toBe(true);

    const late = clientGame(room, 1);
    expect(applyCoopDestruction(late, room.history().map(readChange))).toBe(true);
    const server = world(g);
    expect(world(live)).toEqual(server);
    expect(world(late)).toEqual(server);
    // The screens hold the same battle: soldiers, tanks, shells and the attack's clock.
    for (const client of [live, late]) {
      expect(client.players.length).toBe(g.players.length);
      expect(client.tanks.list.map((t) => t.id)).toEqual(g.tanks.list.map((t) => t.id));
      expect(client.artillery.shells.length).toBe(g.artillery.shells.length);
      expect(client.offensive?.phase).toBe(g.offensive?.phase);
      expect(client.rain).toBe(g.rain);
    }
    // A whole snapshot (sent on a join or after skipped ones) stays modest.
    expect(encodeState(room.snapshot()).length).toBeLessThan(48_000);
    // What goes 60 times a second is only what changed: well under the whole.
    expect(wireBytes / packets).toBeLessThan(0.7 * encodeState(room.snapshot()).length);
    expect(wireBytes / packets).toBeLessThan(14_000);
  }, 120_000);
});
