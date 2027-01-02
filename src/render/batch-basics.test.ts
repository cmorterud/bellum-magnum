import { expect, it } from "vitest";
import { everyField } from "../battlefields";
import { hasLamps } from "./batch-basics";

it("keeps the code for lamps only where something besides the sun lights the field", () => {
  const lit = everyField.filter(hasLamps).map((map) => map.id);
  expect(lit.sort()).toEqual(["fort-vaux", "last-trench", "night-raid", "st-eloi", "zeppelin"]);
});
