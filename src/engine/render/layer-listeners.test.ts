import { EventHandler } from "playcanvas";
import { expect, it } from "vitest";
import { shareListeners } from "./layer-listeners";

const setup = () => {
  const source = new EventHandler(),
    told: string[] = [],
    part = (name: string) => ({ name, shared: true, hear: (x: unknown) => told.push(`${name} ${x}`) }),
    stats = shareListeners(source, ["add", "remove"], (s) => !!(s as { shared?: boolean })?.shared);
  return { source, told, part, stats };
};

it("tells every part, in the order they came, with one listener in the engine's list", () => {
  const { source, told, part, stats } = setup();
  for (const name of ["a", "b", "c"]) {
    const p = part(name);
    source.on("add", p.hear, p);
  }
  source.fire("add", 7);
  expect(told).toEqual(["a 7", "b 7", "c 7"]);
  expect(stats.heard("add")).toBe(3);
  expect((source as unknown as { _callbacks: Map<string, unknown[]> })._callbacks.get("add")).toHaveLength(1);
});

it("stops telling a part that leaves, even one that leaves while others are told", () => {
  const { source, told, part, stats } = setup(),
    b = part("b"),
    a = { shared: true, hear: () => handle.off() };
  source.on("add", a.hear, a);
  const handle = source.on("add", b.hear, b);
  source.fire("add", 1);
  source.fire("add", 2);
  expect(told).toEqual([]);
  expect(stats.heard("add")).toBe(1);
});

it("leaves other listeners and other events to the engine", () => {
  const { source, told, part } = setup(),
    a = part("a"),
    own = source.on("add", (x: unknown) => told.push(`own ${x}`));
  source.on("moved", a.hear, a);
  source.fire("add", 1);
  source.fire("moved", 2);
  own.off();
  source.fire("add", 3);
  expect(told).toEqual(["own 1", "a 2"]);
});
