// A player's own name online: his page sends the number behind it with his
// first inputs, and the room writes it on his soldier for every screen.
import { expect, it } from "vitest";
import { idle } from "../command";
import { nameOnly, playerName } from "../soldier-name";
import { shownName } from "../soldier-names";
import { seatName } from "./fair-play";
import { mates } from "./hud";
import { readClientMessage, type Seat } from "./protocol";
import { CoopRoom } from "./room";

function testRoom() {
  const room = new CoopRoom(["rifleman", "marksman"]);
  room.game.commandOverride = () => idle();
  room.step(33);
  return room;
}
let sequence = 0,
  now = 33;
const send = (room: CoopRoom, seat: Seat, nameSeed: number) => {
  const message = readClientMessage(JSON.stringify({ type: "input", round: 1, sequence: ++sequence, command: { ...idle(), nameSeed } }));
  if (message?.type !== "input") throw new Error("refused");
  room.input(seat, message, (now += 5));
  room.step((now += 33));
};
const seed = 30 + 32 * 2; // J. Hartley, L. Hardy in France

it("puts each player's own name on his soldier for the others to read", () => {
  const room = testRoom(),
    [a, b] = room.game.players;
  const screen = { map: room.game.map, localPlayerId: 1, humanPlayerIds: room.game.humanPlayerIds };
  expect(shownName(screen, a)).toBe("Player 1");
  send(room, 0, seed);
  expect(a.name).toBe(playerName(seed, a.faction!).name);
  expect(shownName(screen, a)).toBe(a.name);
  expect(shownName(screen, b)).toBe("YOU");
  expect(room.snapshot().players.find((p) => p.id === 0)?.name).toBe(a.name);
});

it("gives a second man of the same name his next initial", () => {
  const room = testRoom(),
    [a, b] = room.game.players;
  send(room, 0, seed);
  send(room, 1, seed);
  expect(b.name).not.toBe(a.name);
  expect(b.name!.split(" ").at(-1)).toBe(a.name!.split(" ").at(-1));
});

it("takes the name away when a bot has the soldier again, and from the next player", () => {
  const room = testRoom(),
    a = room.game.players[0];
  send(room, 0, seed);
  room.leave(0);
  expect(a.name).toBeUndefined();
  a.name = "T. Wilson"; // a bot from someone's last battle
  room.join(0, "rifleman");
  expect(a.name).toBeUndefined();
});

it("sends no more of the number than the name needs", () => {
  const whole = 1_234_567_890;
  expect(nameOnly(whole)).toBeLessThan(256);
  for (const army of ["british", "french", "german", "anzac", "ottoman"] as const)
    expect(playerName(nameOnly(whole), army).name).toBe(playerName(whole, army).name);
});

it("names teammates on their markers, and a vote's player with his place in the list", () => {
  expect(mates(0, [0, 1], [true, true], [], (s) => (s === 1 ? "L. Hardy" : undefined))[0].name).toBe("L. Hardy");
  expect(mates(0, [0, 1], [true, true], [])[0].name).toBe("Teammate");
  expect(seatName(4, "L. Hardy")).toBe("L. Hardy (Player 5)");
  expect(seatName(4)).toBe("Player 5");
});
