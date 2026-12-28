import { expect, it, vi } from "vitest";
import { RoomSockets } from "./room-sockets";
import { FakeSocket } from "./test-room";

const settled = () => new Promise((done) => setTimeout(done));
const socket = () => new FakeSocket() as FakeSocket & WebSocket;

it("hears a room's connections itself, and reports each one's end once", async () => {
  const message = vi.fn(),
    closed = vi.fn(),
    sockets = new RoomSockets({ getWebSockets: () => [] }, { message, closed });
  const one = socket(),
    two = socket();
  sockets.accept(one);
  sockets.accept(two);
  expect(sockets.all()).toEqual([one, two]);
  one.listeners.message({ data: "hello" });
  one.listeners.error({});
  one.listeners.close({ code: 1006 });
  await settled();
  expect(message).toHaveBeenCalledWith(one, "hello");
  expect(closed).toHaveBeenCalledTimes(1);
  two.listeners.close({ code: 1001 });
  await settled();
  expect(closed).toHaveBeenLastCalledWith(two, 1001);
  expect(sockets.all()).toEqual([]);
});

it("finishes with a page's message before it reads the next one or its goodbye", async () => {
  const heard: string[] = [];
  let joined = () => {};
  const sockets = new RoomSockets(
    { getWebSockets: () => [] },
    {
      message: async (_, data) => {
        if (data === "join") await new Promise<void>((done) => (joined = done));
        heard.push(data as string);
      },
      closed: () => heard.push("closed"),
    },
  );
  const [slow, other] = [socket(), socket()];
  sockets.accept(slow);
  sockets.accept(other);
  slow.listeners.message({ data: "join" });
  slow.listeners.message({ data: "leave" });
  slow.listeners.close({ code: 1000 });
  other.listeners.message({ data: "input" });
  await settled();
  expect(heard).toEqual(["input"]);
  joined();
  await settled();
  expect(heard).toEqual(["input", "join", "leave", "closed"]);
});
