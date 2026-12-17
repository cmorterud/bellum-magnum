// Changing kit mid-match in co-op: the pause menu's choice rides the player's
// inputs, the room takes it dead, downed or alive, and it comes with the next life.
import { expect, it } from "vitest";
import { idle } from "../command";
import { CoopRoom } from "./room";
import { readClientMessage } from "./protocol";

function testRoom() {
  const room = new CoopRoom(["rifleman", "marksman"]);
  room.game.commandOverride = () => idle();
  return room;
}
let sequence = 0;
const send = (room: CoopRoom, seat: 0 | 1, loadout: string, now: number) => {
  const message = readClientMessage(JSON.stringify({ type: "input", round: 1, sequence: ++sequence, command: { ...idle(), loadout } }));
  if (message?.type !== "input") throw new Error("refused");
  room.input(seat, message, now);
};

it("takes a kit change while alive and issues it on the next life", () => {
  const room = testRoom(),
    p = room.game.players[0];
  room.step(33);
  send(room, 0, "emplacement", 40);
  room.step(66);
  expect(p.loadout).toBe("rifleman");
  expect(p.pendingLoadout).toBe("emplacement");
  Object.assign(p, { hp: 0, respawnAt: room.game.tick + 2 });
  for (let t = 100; t < 400; t += 33) room.step(t);
  expect(p.hp).toBeGreaterThan(0);
  expect(p.loadout).toBe("emplacement");
});

it("takes a kit change from a dead player waiting to redeploy", () => {
  const room = testRoom(),
    p = room.game.players[1];
  room.step(33);
  Object.assign(p, { hp: 0, respawnAt: room.game.tick + 60 });
  send(room, 1, "rifleman", 40);
  room.step(66);
  expect(p.pendingLoadout).toBe("rifleman");
  for (let t = 100; t < 3000 && p.hp <= 0; t += 33) room.step(t);
  expect(p.loadout).toBe("rifleman");
});

it("refuses kits the army doesn't issue on this battlefield", () => {
  const room = testRoom(),
    p = room.game.players[0];
  room.step(33);
  // Fort Vaux: no tanks, no trench mortar, no periscope rifle.
  let now = 33;
  for (const kit of ["antiTank", "mortar", "periscope"]) {
    send(room, 0, kit, now + 5);
    room.step((now += 33));
    expect(p.pendingLoadout, kit).toBe("rifleman");
  }
});
