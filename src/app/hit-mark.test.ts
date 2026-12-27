import { expect, it } from "vitest";
import { HitMark, markAt, markShapes, type MarkKind } from "./hit-mark";

it("is full strength and largest on its first picture, then settles and goes", () => {
  for (const kind of Object.keys(markShapes) as MarkKind[]) {
    const { stand, fade } = markShapes[kind];
    expect(markAt(kind, 0).opacity).toBe(1);
    expect(markAt(kind, 0).scale).toBeGreaterThan(markAt(kind, 1).scale);
    expect(markAt(kind, 3).scale).toBeCloseTo(1);
    expect(markAt(kind, stand + fade).opacity).toBe(0);
    expect(markAt(kind, 0, 1, true).scale).toBeCloseTo(1);
  }
});

it("tells a graze from a kill by shape and time, not colour alone", () => {
  const { hit, down, kill } = markShapes;
  expect(kill.to - kill.from).toBeGreaterThan(down.to - down.from);
  expect(down.to - down.from).toBeGreaterThan(hit.to - hit.from);
  expect(kill.stand).toBeGreaterThan(hit.stand);
});

it("keeps the battle's clock, and starts again for the next hit", () => {
  const el = { className: "", innerHTML: "", style: { opacity: "", transform: "" } },
    mark = new HitMark(el as unknown as HTMLElement);
  mark.show("hit");
  mark.draw(50);
  mark.draw(50);
  expect([el.className, el.style.opacity]).toEqual(["hit", "1.00"]);
  mark.draw(54);
  mark.show("kill");
  mark.draw(55);
  expect([el.className, el.style.opacity]).toEqual(["kill", "1.00"]);
  mark.draw(100);
  expect(el.style.opacity).toBe("0");
});
