import { afterEach, expect, it, vi } from "vitest";
import { finish } from "../engine/sliced-work";
import { awaitPropModels, propModel } from "./blender-props";

afterEach(() => vi.unstubAllGlobals());

it("waits for nothing, and draws the shapes made in code, when the models are not to be shown", () => {
  vi.stubGlobal("location", { search: "?blender=0" });
  finish(awaitPropModels({ id: "verdun" }));
  expect(propModel("sandbags")).toBeUndefined();
});

it("keeps the shapes made in code for good when a model can't be had", async () => {
  vi.stubGlobal("location", { search: "" });
  const fetched = vi.fn(async () => new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetched);
  for (let work = awaitPropModels({ id: "verdun" }), step = work.next(); !step.done; step = work.next()) await step.value;
  expect(fetched).toHaveBeenCalledTimes(4);
  expect(propModel("sandbags")).toBeUndefined();
});
