import { describe, expect, it } from "vitest";
import { Afterwards } from "./afterwards";

describe("work left for after the start button", () => {
  const job = (log: string[], name: string, steps = 2) =>
    (function* () {
      for (let i = 0; i < steps; i++) {
        log.push(`${name}${i}`);
        yield;
      }
    })();

  it("takes the longest waiting job first, a frame's share at a time", () => {
    const log: string[] = [],
      left = new Afterwards();
    let clock = 0;
    const now = () => clock++;
    left.set("a", job(log, "a"));
    left.set("b", job(log, "b"));
    left.run(0, now);
    expect(log).toEqual(["a0", "a1"]);
    expect(left.size).toBe(1);
    left.run(100, now);
    expect(log).toEqual(["a0", "a1", "b0", "b1"]);
    expect(left.size).toBe(0);
  });

  it("does a job at once for whoever needs it, and only once", () => {
    const log: string[] = [],
      left = new Afterwards();
    left.set("a", job(log, "a"));
    left.step();
    left.finish("a");
    left.finish("a");
    expect(log).toEqual(["a0", "a1"]);
    expect(left.step()).toBe(false);
  });

  it("lets a job drop itself or be set anew while it runs", () => {
    const log: string[] = [],
      left = new Afterwards();
    left.set(
      "a",
      (function* () {
        left.drop("a");
        left.set("a", job(log, "new", 1));
      })(),
    );
    left.step();
    expect(left.size).toBe(1);
    while (left.step());
    expect(log).toEqual(["new0"]);
  });

  it("stops when it need not wait any more, and leaves the rest", async () => {
    const log: string[] = [],
      left = new Afterwards();
    left.set("a", job(log, "a", 10));
    await left.runWhile(() => log.length < 3);
    expect(log).toHaveLength(3);
    expect(left.size).toBe(1);
  });
});
