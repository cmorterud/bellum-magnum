import { expect, it } from "vitest";
import {  as maps } from "../battlefields";
import { hasLamps } from "./batch-basics";

it("keeps the code for lamps only where something besides the sun lights the field", () => {
  const lit = Object.values(maps)
    .filter(hasLamps)
    .map((map) => map.id)
    .sort();
  expect(lit).toEqual(["fort-vaux", "night-raid", "st-eloi", "zeppelin"]);
});
