import { expect, it } from "vitest";
import { applyPatch, isPatch, patchOf, SentFields, SentTree } from "./delta";

it("patches nested objects and lists and rebuilds the next value", () => {
  const last = { a: 1, list: [1, 2, { x: 1 }], gone: true, deep: { keep: [1], move: 2 } };
  const next = { a: 1, list: [1, 3, { x: 2 }, 4], deep: { keep: [1], move: 3 } };
  const patch = patchOf(last, next);
  expect(isPatch(patch)).toBe(true);
  expect(applyPatch(last, patch)).toEqual(next);
  expect(patchOf(next, structuredClone(next))).toBeUndefined();
  // A patch to something never received asks for the whole again.
  expect(applyPatch(undefined, patch)).toBeUndefined();
});

it("sends only the fields and keys that changed", () => {
  const fields = new SentFields<{ id: number; x: number; hp?: number }>();
  expect(fields.change({ id: 3, x: 1.00001, hp: 100 })).toEqual({ id: 3, x: 1.00001, hp: 100 });
  // Within the wire's 3 decimals the position has not moved.
  expect(fields.change({ id: 3, x: 1.0002, hp: 100 })).toEqual({ id: 3 });
  expect(fields.change({ id: 3, x: 2 })).toEqual({ id: 3, x: 2, "-": ["hp"] });
  const tree = new SentTree();
  expect(tree.change({ phase: "battle", flags: [1, 2] }).changed).toEqual({ phase: "battle", flags: [1, 2] });
  expect(tree.change({ phase: "battle", flags: [1, 2] })).toEqual({ changed: {}, patch: {}, gone: [] });
  expect(tree.change({ flags: [1, 2] }).gone).toEqual(["phase"]);
});
