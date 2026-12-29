import { expect, it } from "vitest";
import { plainGroundPS } from "./plain-ground";

// Direct3D makes every such read for every pixel, whatever branch it stands in.
it("colours the ground with few reads", () => {
  expect(plainGroundPS.match(/texture2D(Bias|Grad)?\(/g)!.length).toBeLessThanOrEqual(6);
});
