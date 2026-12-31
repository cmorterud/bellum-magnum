import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runSliced } from "../engine/sliced-work";
import { gunFiles } from "./blender-guns";

const rifleman = { weaponId: "SMLE Mk III", inventory: undefined };
const atOnce = { pause: async () => {} };
/** Afresh each time: what came or didn't is kept for the visit. */
const load = () => import("./held-models");
let asked: string[];
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  asked = [];
  vi.stubGlobal("location", { search: "" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const answer = (reply: () => Promise<unknown>) =>
  vi.stubGlobal("fetch", (path: string) => {
    asked.push(path.split("/").pop()!);
    return reply();
  });

it("holds a battle up once, five seconds, for models that never come", async () => {
  answer(() => new Promise(() => {}));
  const { awaitHeldModels, handsModel } = await load();
  let made = 0;
  void runSliced(awaitHeldModels(rifleman), atOnce).then(() => made++);
  await vi.advanceTimersByTimeAsync(4900);
  expect(made).toBe(0);
  await vi.advanceTimersByTimeAsync(200);
  expect(made).toBe(1);
  void runSliced(awaitHeldModels(rifleman), atOnce).then(() => made++);
  await vi.advanceTimersByTimeAsync(10);
  expect(made).toBe(2);
  expect(handsModel()).toBeUndefined();
});
it("asks for each file once, and goes on without those that can't be had", async () => {
  answer(async () => ({ ok: false, status: 404 }));
  const { askForGuns, awaitHeldModels, handsInTime } = await load();
  void askForGuns(rifleman);
  expect(await handsInTime()).toBe(false);
  await runSliced(awaitHeldModels(rifleman));
  expect(asked.sort()).toEqual(["bayonet_british.glb", "explosives.glb", "hands.glb", "melee.glb", "smle.glb"]);
});
it("asks for nothing when today's shapes are wanted", async () => {
  vi.stubGlobal("location", { search: "?blender=0" });
  answer(() => new Promise(() => {}));
  const { awaitHeldModels } = await load();
  await runSliced(awaitHeldModels(rifleman));
  expect(asked).toEqual([]);
});
it("knows what each weapon needs", () => {
  expect(gunFiles("Scoped SMLE")).toEqual(["smle", "scope", "bayonet_british"]);
  expect(gunFiles("Trainer rifle")).toEqual([]);
});
