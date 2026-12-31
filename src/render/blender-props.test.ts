import { afterEach, expect, it, vi } from "vitest";
import { finish } from "../engine/sliced-work";
import { awaitPropModels, propModel } from "./blender-props";

afterEach(() => vi.unstubAllGlobals());

it("waits for nothing, and draws today's shapes, without the switch", () => {
  finish(awaitPropModels());
  expect(propModel("sandbags")).toBeUndefined();
});

it("keeps today's shapes for good when a model can't be had", async () => {
  vi.stubGlobal("location", { search: "?blender" });
  const fetched = vi.fn(async () => new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetched);
  for (let work = awaitPropModels(), step = work.next(); !step.done; step = work.next()) await step.value;
  expect(fetched).toHaveBeenCalledTimes(2);
  expect(propModel("sandbags")).toBeUndefined();
});
