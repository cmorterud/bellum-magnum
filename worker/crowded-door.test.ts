import { afterEach, expect, it, vi } from "vitest";
import { FakeSocket, testRoom } from "./test-room";

// Every player of a room whose connection broke comes back in the same moment.
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

class Door extends FakeSocket {
  code?: number;
  accept() {}
  close(code?: number, reason?: string) {
    this.code = code;
    super.close(code, reason);
  }
}

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["pb-abcdefghjkmq", 32],
  ["sq-abcdefghjkmq", 4],
])("lets everybody of %s knock at once, and turns nobody away for good", async (name, players) => {
  const doors: Door[] = [];
  vi.stubGlobal(
    "WebSocketPair",
    class {
      0 = {};
      1 = new Door(null);
      constructor() {
        doors.push(this[1]);
      }
    },
  );
  // Node's Response refuses a 101.
  vi.stubGlobal("Response", class {});
  const room = await testRoom(name);
  const knock = () => room.inner.fetch(new Request(`https://game.test/coop/${name}`));
  for (let i = 0; i < players; i++) await knock();
  expect(doors.filter((d) => d.closed)).toEqual([]);
  // A crowd beyond that is asked to try again: an error would have its pages give up.
  for (let i = 0; i < 20; i++) await knock();
  const turned = doors.filter((d) => d.closed);
  expect(turned.length).toBeGreaterThan(0);
  for (const door of turned) {
    expect(door.code).toBe(1013);
    expect(door.sent).toEqual([]);
  }
});
