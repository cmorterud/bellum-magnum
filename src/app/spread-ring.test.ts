import { expect, it } from "vitest";
import { glideMs, SpreadRing } from "./spread-ring";

function ring() {
  const sizes: string[] = [],
    hidden = { now: true };
  const el = {
    classList: { toggle: (_: string, on: boolean) => (hidden.now = on) },
    style: { setProperty: (_: string, value: string) => sizes.push(value) },
  };
  return { ring: new SpreadRing(el as unknown as HTMLElement), sizes, hidden };
}

it("glides to a new size with the pictures, then writes nothing more", () => {
  const { ring: r, sizes, hidden } = ring();
  r.aim(20, 0);
  expect([sizes.at(-1), hidden.now]).toEqual(["20px", false]);
  r.aim(40, 100);
  r.draw(100 + glideMs / 2);
  expect(sizes.at(-1)).toBe("30px");
  r.draw(100 + glideMs);
  expect(sizes.at(-1)).toBe("40px");
  const written = sizes.length;
  for (let t = 200; t < 400; t += 20) {
    r.aim(40, t);
    r.draw(t);
  }
  expect(sizes).toHaveLength(written);
});

it("turns towards the newest size from where it is", () => {
  const { ring: r, sizes } = ring();
  r.aim(20, 0);
  r.aim(40, 100);
  r.aim(20, 100 + glideMs / 2);
  expect(sizes.at(-1)).toBe("30px");
  r.draw(100 + glideMs);
  expect(sizes.at(-1)).toBe("25px");
});

it("hides at the first word", () => {
  const { ring: r, sizes, hidden } = ring();
  hidden.now = false;
  r.aim(0, 0);
  r.draw(20);
  expect([sizes.length, hidden.now]).toEqual([0, true]);
});

it("comes back at its size after hiding", () => {
  const { ring: r, sizes, hidden } = ring();
  r.aim(20, 0);
  r.aim(0, 100);
  expect(hidden.now).toBe(true);
  r.draw(120);
  expect(sizes).toEqual(["20px"]);
  r.aim(60, 500);
  expect([sizes.at(-1), hidden.now]).toEqual(["60px", false]);
});
